import express from "express";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { transacao } from "./db.js";
import { motor, retrato, STATUS_TESOURARIA, hojeISO } from "./razao.js";

const PUBLICO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const COOKIE = "csnb_sessao";
const PAPEIS_DIRETORIA = ["administracao", "tesouraria", "projetos", "comunicacao"];
const MSG_CODIGO = "Se este e-mail estiver no cadastro de associados, você vai receber um código em instantes. Confira também a caixa de spam.";
const MSG_INVALIDO = "Código inválido ou expirado. Confira os números ou peça um novo código.";

export const normEmail = e => String(e || "").trim().toLowerCase();
const emailOk = e => e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const sha = s => crypto.createHash("sha256").update(s).digest();
const shaHex = s => crypto.createHash("sha256").update(s).digest("hex");
const espera = ms => new Promise(r => setTimeout(r, ms));
const mascararEmail = e => { const [u, d] = String(e).split("@"); return d ? u.slice(0, 2) + "•••@" + d : "—"; };

class ErroHttp extends Error { constructor(status, msg) { super(msg); this.status = status; } }

/**
 * Cria o app HTTP.
 * deps.pool: pg.Pool · deps.workos: { createMagicAuth, authenticateWithMagicAuth } · deps.cfg: ver config.js
 * deps.log: função de log sem PII (padrão console.error).
 */
export function criarApp({ pool, workos, cfg, agenda = null, log = (...a) => console.error(...a), atrasoMinimoMs = 600 }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", /^\d+$/.test(String(cfg.trustProxy)) ? Number(cfg.trustProxy) : cfg.trustProxy);

  app.use((req, res, next) => {
    res.set({
      "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    });
    if (cfg.cookieSeguro) res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });

  // Mudanças só por JSON e da mesma origem (proteção contra CSRF, além do SameSite do cookie).
  app.use((req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    const origem = req.get("origin");
    if (origem && cfg.appUrl && origem !== cfg.appUrl) return res.status(403).json({ erro: "Origem não permitida." });
    if (!req.is("application/json")) return res.status(415).json({ erro: "Envie os dados em JSON." });
    next();
  });

  const json = express.json({ limit: "100kb" });
  const jsonGrande = express.json({ limit: "40mb", verify: (req, _res, buf) => { req.corpoHash = shaHex(buf); } });

  /* ---------- utilidades ---------- */
  async function auditar(db, quem, acao, entidade, entidadeId, resumo) {
    await db.query("insert into audit_log (quem, acao, entidade, entidade_id, resumo) values ($1,$2,$3,$4,$5)", [quem, acao, entidade || null, entidadeId || null, resumo || null]);
  }
  /** Limite por janela, contado no banco (vale com várias instâncias). A chave é um hash: nada de e-mail ou IP guardado. */
  async function dentroDoLimite(tipo, valor, max, minutos) {
    const chave = tipo + ":" + shaHex(String(valor));
    const r = await pool.query("select count(*)::int n from rate_events where chave=$1 and em > now() - make_interval(mins => $2)", [chave, minutos]);
    if (r.rows[0].n >= max) return false;
    await pool.query("insert into rate_events (chave) values ($1)", [chave]);
    if (Math.random() < 0.02) pool.query("delete from rate_events where em < now() - interval '1 day'").catch(() => {});
    return true;
  }
  async function pessoasDoEmail(db, email) {
    return (await db.query(
      "select p.id, p.nome, p.status from identities i join people p on p.id=i.person_id where i.tipo='email' and i.valor=$1",
      [email])).rows;
  }
  async function papeisDe(db, personId, email) {
    const set = new Set();
    if (cfg.adminEmails.includes(email)) set.add("administracao");
    if (personId) (await db.query("select papel from person_roles where person_id=$1", [personId])).rows.forEach(r => set.add(r.papel));
    return [...set];
  }
  async function podeReceberCodigo(email) {
    if (cfg.adminEmails.includes(email)) return true;
    const ps = await pessoasDoEmail(pool, email);
    if (ps.some(p => p.status === "ativo")) return true;
    // Diretoria com papel concedido também entra, mesmo sem estar ativa como associada.
    const r = await pool.query("select 1 from identities i join person_roles r on r.person_id=i.person_id where i.tipo='email' and i.valor=$1 limit 1", [email]);
    return r.rowCount > 0;
  }
  const lerCookie = req => {
    const h = req.get("cookie") || "";
    for (const p of h.split(";")) { const [k, ...v] = p.trim().split("="); if (k === COOKIE) return decodeURIComponent(v.join("=")); }
    return null;
  };
  const opcoesCookie = maxAge => ({ httpOnly: true, secure: cfg.cookieSeguro, sameSite: "lax", path: "/", maxAge });

  /* ---------- sessão ---------- */
  const sessao = async (req, res, next) => {
    try {
      const tok = lerCookie(req);
      req.s = null;
      if (tok) {
        const r = await pool.query(
          "update sessions set visto_em=now() where token_hash=$1 and expira_em > now() returning person_id, email",
          [sha(tok)]);
        if (r.rowCount) {
          const s = r.rows[0];
          const p = s.person_id ? (await pool.query("select id, nome, matricula, status from people where id=$1", [s.person_id])).rows[0] : null;
          req.s = { pessoa: p || null, email: s.email, papeis: await papeisDe(pool, s.person_id, s.email) };
        }
      }
      next();
    } catch (e) { next(e); }
  };
  const exigeSessao = (req, res, next) => req.s ? next() : res.status(401).json({ erro: "Entre novamente para continuar." });
  const exigeAssociado = (req, res, next) => {
    if (!req.s) return res.status(401).json({ erro: "Entre novamente para continuar." });
    if (!req.s.pessoa || req.s.pessoa.status !== "ativo") return res.status(403).json({ erro: "Esta área é só para associados admitidos." });
    next();
  };
  const exigePapel = (...ps) => (req, res, next) => {
    if (!req.s) return res.status(401).json({ erro: "Entre novamente para continuar." });
    if (!req.s.papeis.some(p => ps.includes(p))) return res.status(403).json({ erro: "Você não tem permissão para esta área." });
    next();
  };
  const quem = req => req.s.pessoa ? req.s.pessoa.id : "administração (bootstrap)";

  /* ---------- autenticação: código por e-mail (WorkOS Magic Auth) ---------- */
  app.post("/api/auth/codigo", json, async (req, res, next) => {
    const inicio = Date.now();
    try {
      const email = normEmail(req.body && req.body.email);
      if (!emailOk(email)) return res.status(400).json({ erro: "Confira o e-mail: ele precisa ter @ e domínio." });
      if (!await dentroDoLimite("ip-codigo", req.ip, 20, 10) || !await dentroDoLimite("email-codigo", email, 3, 10))
        return res.status(429).json({ erro: "Muitos pedidos de código. Aguarde 10 minutos e tente de novo." });
      // Só pede código ao WorkOS para quem pode entrar; a resposta é igual nos dois casos.
      if (await podeReceberCodigo(email)) {
        try { await workos.createMagicAuth({ email, ipAddress: req.ip, userAgent: req.get("user-agent") || undefined }); }
        catch (e) { log("workos createMagicAuth falhou:", e && (e.status || e.code || e.name)); }
      }
      await espera(Math.max(0, atrasoMinimoMs - (Date.now() - inicio)));
      res.json({ ok: true, mensagem: MSG_CODIGO });
    } catch (e) { next(e); }
  });

  app.post("/api/auth/entrar", json, async (req, res, next) => {
    try {
      const email = normEmail(req.body && req.body.email), code = String((req.body && req.body.codigo) || "").replace(/\D/g, "");
      if (!emailOk(email) || code.length !== 6) return res.status(400).json({ erro: "Digite os 6 números do código que chegou no seu e-mail." });
      if (!await dentroDoLimite("ip-entrar", req.ip, 30, 15) || !await dentroDoLimite("email-entrar", email, 5, 15))
        return res.status(429).json({ erro: "Muitas tentativas. Aguarde 15 minutos e peça um novo código." });
      if (!await podeReceberCodigo(email)) return res.status(401).json({ erro: MSG_INVALIDO });
      let auth;
      try { auth = await workos.authenticateWithMagicAuth({ clientId: cfg.workosClientId, code, email, ipAddress: req.ip, userAgent: req.get("user-agent") || undefined }); }
      catch (e) { return res.status(401).json({ erro: MSG_INVALIDO }); }
      if (!auth || !auth.user || normEmail(auth.user.email) !== email) return res.status(401).json({ erro: MSG_INVALIDO });

      // O e-mail prova controle do e-mail, não titularidade: só vincula com correspondência única (seção 6).
      const ativos = (await pessoasDoEmail(pool, email)).filter(p => p.status === "ativo");
      const todos = await pessoasDoEmail(pool, email);
      const pessoa = ativos.length === 1 ? ativos[0] : todos.length === 1 ? todos[0] : null;
      const token = crypto.randomBytes(32).toString("base64url");
      const ms = cfg.sessaoDias * 864e5;
      await transacao(pool, async c => {
        await c.query("insert into sessions (token_hash, person_id, email, workos_user_id, expira_em) values ($1,$2,$3,$4, now() + make_interval(days => $5))",
          [sha(token), pessoa ? pessoa.id : null, email, auth.user.id, cfg.sessaoDias]);
        if (pessoa) await c.query("update identities set verificado_em=now() where tipo='email' and valor=$1 and person_id=$2", [email, pessoa.id]);
        await auditar(c, pessoa ? pessoa.id : (cfg.adminEmails.includes(email) ? "administração (bootstrap)" : "sem vínculo"), "entrou", "sessao", null,
          { vinculo: pessoa ? "unico" : todos.length > 1 ? "ambiguo" : "nenhum" });
      });
      res.cookie(COOKIE, token, opcoesCookie(ms));
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  app.post("/api/auth/sair", json, async (req, res, next) => {
    try {
      const tok = lerCookie(req);
      if (tok) await pool.query("delete from sessions where token_hash=$1", [sha(tok)]);
      res.clearCookie(COOKIE, opcoesCookie(0));
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  app.get("/api/auth/sessao", sessao, async (req, res, next) => {
    try {
      if (!req.s) return res.json({ logado: false });
      const p = req.s.pessoa;
      let estado = "associado";
      if (!p) {
        const n = (await pessoasDoEmail(pool, req.s.email)).length;
        estado = n > 1 ? "revisao" : "sem_cadastro";
      } else if (p.status !== "ativo") estado = p.status === "candidato" ? "candidato" : "revisao";
      res.json({ logado: true, estado, nome: p ? p.nome : null, papeis: req.s.papeis, diretoria: req.s.papeis.some(x => PAPEIS_DIRETORIA.includes(x)) });
    } catch (e) { next(e); }
  });

  /* ---------- associado ---------- */
  async function lerConfig(db) {
    const r = await db.query("select chave, valor from settings where chave in ('pix','contatos')");
    const m = Object.fromEntries(r.rows.map(x => [x.chave, x.valor]));
    return { pix: m.pix || {}, contatos: m.contatos || {} };
  }
  app.get("/api/me", sessao, exigeSessao, async (req, res, next) => {
    try {
      const p = req.s.pessoa;
      res.json({ nome: p ? p.nome : null, matricula: p && p.matricula ? "CSNB-" + String(p.matricula).padStart(4, "0") : null, email: req.s.email, status: p ? p.status : null, papeis: req.s.papeis });
    } catch (e) { next(e); }
  });

  app.get("/api/me/financeiro", sessao, exigeAssociado, async (req, res, next) => {
    try {
      const p = req.s.pessoa;
      const [snap, conf, ad] = await Promise.all([
        pool.query("select dados, gerado_em from member_snapshots where person_id=$1", [p.id]),
        lerConfig(pool),
        pool.query("select adesao from people where id=$1", [p.id]),
      ]);
      const base = { n: p.nome, mat: p.matricula ? "CSNB-" + String(p.matricula).padStart(4, "0") : "", email: req.s.email, ad: ad.rows[0] ? ad.rows[0].adesao : "" };
      const dados = snap.rowCount ? snap.rows[0].dados : { s: "conf", owed: 0, conf: [], pt: null, credit: 0, part: null, ob: [], pays: [], ag: null, cob: "Sua situação ainda está sendo conferida pela Tesouraria." };
      res.json({
        ...base, ...dados,
        gerado: snap.rowCount ? snap.rows[0].gerado_em : null,
        grupo: conf.contatos.grupo || "",
        publico: { pix: conf.pix.pix || "", nome: conf.pix.nome || "CLUBE SOCIAL NEGRO BSB", cid: conf.pix.cid || "BRASILIA", mens: conf.pix.mens || 5000, dia: conf.pix.dia || 20, wa: conf.contatos.wa || "", email: conf.contatos.email || "" },
      });
    } catch (e) { next(e); }
  });

  // Verificação de saúde para a hospedagem.
  app.get("/api/saude", async (req, res) => {
    try { await pool.query("select 1"); res.json({ ok: true }); } catch (e) { res.status(503).json({ ok: false }); }
  });

  // Agenda Preta: programação do DF/RIDE e eventos de clubes sociais negros (dados públicos, só para quem entrou).
  app.get("/api/agenda", sessao, exigeSessao, async (req, res) => {
    const visao = req.query.visao === "clubes" ? "clubes" : "df";
    if (!agenda) return res.status(503).json({ erro: "A agenda não está disponível agora." });
    try { res.set("Cache-Control", "private, max-age=300"); res.json(await agenda(visao)); }
    catch (e) { log("agenda preta indisponível:", e && (e.name || e.message)); res.status(503).json({ erro: "Não conseguimos carregar a Agenda Preta agora. Tente de novo em alguns minutos." }); }
  });

  // Contato da Diretoria para quem ainda não entrou (pedir ajuda com o código).
  app.get("/api/contato", async (req, res, next) => {
    try { const c = (await lerConfig(pool)).contatos; res.json({ wa: c.wa || "", email: c.email || "" }); } catch (e) { next(e); }
  });

  /* ---------- Diretoria ---------- */
  const dir = express.Router();
  dir.use(sessao);

  dir.post("/tesouraria/importar", exigePapel("administracao", "tesouraria"), jsonGrande, async (req, res, next) => {
    try {
      const b = req.body;
      if (!b || b.app !== "csnb-tesouraria" || !b.S || !Array.isArray(b.S.members)) throw new ErroHttp(400, "Este arquivo não é um backup da Tesouraria do CSNB.");
      const dup = await pool.query("select id, enviado_em from tesouraria_imports where sha256=$1", [req.corpoHash]);
      if (dup.rowCount) throw new ErroHttp(409, "Este backup já foi importado. Exporte um novo backup na Tesouraria depois de conferir os extratos.");
      const hoje = hojeISO();
      const E = motor(b.S, hoje), S = E.S;
      const resumo = { cadastros: S.members.length, ativos: 0, comEmail: 0, semEmail: 0, emailRepetido: 0, foraDoBackup: 0, situacao: { ok: 0, cred: 0, conf: 0, pend: 0, ac: 0 } };
      const contEmail = new Map();
      for (const m of S.members) { const e = normEmail(m.email); if (emailOk(e)) contEmail.set(e, (contEmail.get(e) || 0) + 1); }
      const out = await transacao(pool, async c => {
        const imp = await c.query("insert into tesouraria_imports (sha256, backup_em, enviado_por, resumo) values ($1,$2,$3,'{}') returning id", [req.corpoHash, String(b.em || ""), quem(req)]);
        const impId = imp.rows[0].id, vistos = [];
        for (const m of S.members) {
          const status = STATUS_TESOURARIA(m.st);
          const p = await c.query(
            `insert into people (ext_id, nome, matricula, status, adesao) values ($1,$2,$3,$4,$5)
             on conflict (ext_id) do update set nome=excluded.nome, matricula=excluded.matricula, status=excluded.status, adesao=excluded.adesao, atualizado_em=now()
             returning id`, [String(m.id), String(m.n || "").trim() || "Sem nome", m.mat || null, status, m.ad || null]);
          const pid = p.rows[0].id; vistos.push(pid);
          const email = normEmail(m.email);
          if (emailOk(email)) {
            resumo.comEmail++;
            if (contEmail.get(email) > 1) resumo.emailRepetido++;
            await c.query("delete from identities where person_id=$1 and tipo='email' and valor<>$2", [pid, email]);
            await c.query("insert into identities (person_id, tipo, valor) values ($1,'email',$2) on conflict do nothing", [pid, email]);
          } else {
            resumo.semEmail++;
            await c.query("delete from identities where person_id=$1 and tipo='email'", [pid]);
          }
          if (status === "ativo") {
            resumo.ativos++;
            const r = retrato(E, m);
            resumo.situacao[r.s] = (resumo.situacao[r.s] || 0) + 1;
            await c.query(`insert into member_snapshots (person_id, dados, gerado_em, import_id) values ($1,$2,now(),$3)
              on conflict (person_id) do update set dados=excluded.dados, gerado_em=excluded.gerado_em, import_id=excluded.import_id`, [pid, r, impId]);
          } else {
            await c.query("delete from member_snapshots where person_id=$1", [pid]);
          }
        }
        resumo.foraDoBackup = (await c.query("select count(*)::int n from people where ext_id is not null and not (id = any($1::uuid[]))", [vistos])).rows[0].n;
        const cfgT = S.cfg;
        await c.query(`insert into settings (chave, valor, atualizado_por) values ('pix',$1,$2)
          on conflict (chave) do update set valor=excluded.valor, atualizado_por=excluded.atualizado_por, atualizado_em=now()`,
          [{ pix: String(cfgT.pix || "").replace(/\D/g, ""), nome: cfgT.nome, cid: cfgT.cid, mens: cfgT.mens, ades: cfgT.ades, dia: cfgT.dia }, quem(req)]);
        await c.query("update tesouraria_imports set resumo=$1 where id=$2", [resumo, impId]);
        await auditar(c, quem(req), "importou backup da Tesouraria", "tesouraria_imports", String(impId), resumo);
        return { id: impId, resumo };
      });
      res.json(out);
    } catch (e) { next(e); }
  });

  dir.get("/tesouraria/importacoes", exigePapel(...PAPEIS_DIRETORIA), async (req, res, next) => {
    try { res.json((await pool.query("select id, backup_em, enviado_em, resumo from tesouraria_imports order by id desc limit 50")).rows); } catch (e) { next(e); }
  });

  dir.get("/associados", exigePapel(...PAPEIS_DIRETORIA), async (req, res, next) => {
    try {
      const r = await pool.query(`select p.id, p.nome, p.matricula, p.status, s.dados->>'s' situacao, (s.dados->>'owed')::int em_aberto, jsonb_array_length(coalesce(s.dados->'conf','[]'::jsonb)) n_aberto,
          (select valor from identities i where i.person_id=p.id and i.tipo='email' limit 1) email,
          (select max(verificado_em) from identities i where i.person_id=p.id and i.tipo='email') verificado_em,
          coalesce((select array_agg(papel) from person_roles r where r.person_id=p.id), '{}') papeis
        from people p left join member_snapshots s on s.person_id=p.id order by p.nome`);
      res.json(r.rows.map(x => ({ ...x, email: x.email ? mascararEmail(x.email) : null, matricula: x.matricula ? "CSNB-" + String(x.matricula).padStart(4, "0") : null })));
    } catch (e) { next(e); }
  });

  dir.get("/associados/:id/espelho", exigePapel(...PAPEIS_DIRETORIA), async (req, res, next) => {
    try {
      if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw new ErroHttp(404, "Associado não encontrado.");
      const r = await pool.query("select p.nome, p.matricula, p.status, p.adesao, s.dados, s.gerado_em from people p left join member_snapshots s on s.person_id=p.id where p.id=$1", [req.params.id]);
      if (!r.rowCount) throw new ErroHttp(404, "Associado não encontrado.");
      await auditar(pool, quem(req), "viu a visão espelhada", "people", req.params.id);
      res.json(r.rows[0]);
    } catch (e) { next(e); }
  });

  dir.get("/configuracoes", exigePapel(...PAPEIS_DIRETORIA), async (req, res, next) => {
    try { res.json(await lerConfig(pool)); } catch (e) { next(e); }
  });
  dir.put("/configuracoes", exigePapel("administracao", "comunicacao"), json, async (req, res, next) => {
    try {
      const b = req.body || {}, grupo = String(b.grupo || "").trim(), email = normEmail(b.email), wa = String(b.wa || "").replace(/\D/g, "");
      if (grupo && !/^https:\/\/\S+$/.test(grupo)) throw new ErroHttp(400, "O link do grupo precisa começar com https://");
      if (email && !emailOk(email)) throw new ErroHttp(400, "Confira o e-mail da Diretoria.");
      if (wa && (wa.length < 10 || wa.length > 13)) throw new ErroHttp(400, "Confira o WhatsApp: DDD e número.");
      const valor = { wa, email, grupo };
      await transacao(pool, async c => {
        await c.query(`insert into settings (chave, valor, atualizado_por) values ('contatos',$1,$2)
          on conflict (chave) do update set valor=excluded.valor, atualizado_por=excluded.atualizado_por, atualizado_em=now()`, [valor, quem(req)]);
        await auditar(c, quem(req), "alterou contatos da Diretoria", "settings", "contatos");
      });
      res.json(valor);
    } catch (e) { next(e); }
  });

  dir.get("/papeis", exigePapel("administracao"), async (req, res, next) => {
    try {
      const r = await pool.query("select r.person_id, p.nome, p.matricula, r.papel, r.concedido_em from person_roles r join people p on p.id=r.person_id order by p.nome, r.papel");
      res.json({ papeis: r.rows, bootstrap: cfg.adminEmails.map(mascararEmail) });
    } catch (e) { next(e); }
  });
  dir.post("/papeis", exigePapel("administracao"), json, async (req, res, next) => {
    try {
      const { person_id, papel, conceder } = req.body || {};
      if (!PAPEIS_DIRETORIA.includes(papel)) throw new ErroHttp(400, "Papel desconhecido.");
      if (!/^[0-9a-f-]{36}$/.test(String(person_id))) throw new ErroHttp(400, "Escolha um associado.");
      await transacao(pool, async c => {
        if (conceder) await c.query("insert into person_roles (person_id, papel, concedido_por) values ($1,$2,$3) on conflict do nothing", [person_id, papel, quem(req)]);
        else await c.query("delete from person_roles where person_id=$1 and papel=$2", [person_id, papel]);
        await auditar(c, quem(req), conceder ? "concedeu papel" : "retirou papel", "people", person_id, { papel });
      });
      res.json({ ok: true });
    } catch (e) { next(e); }
  });

  dir.get("/auditoria", exigePapel("administracao", "tesouraria"), async (req, res, next) => {
    try { res.json((await pool.query("select quem, acao, entidade, entidade_id, resumo, em from audit_log order by id desc limit 300")).rows); } catch (e) { next(e); }
  });

  app.use("/api/admin", dir);
  app.use("/api", (req, res) => res.status(404).json({ erro: "Rota não encontrada." }));

  /* ---------- telas ---------- */
  app.use(express.static(PUBLICO, { index: "index.html", maxAge: cfg.producao ? "1h" : 0 }));
  app.get("*", (req, res) => res.sendFile(path.join(PUBLICO, "index.html")));

  app.use((err, req, res, _next) => {
    if (err instanceof ErroHttp) return res.status(err.status).json({ erro: err.message });
    if (err && err.type === "entity.too.large") return res.status(413).json({ erro: "Arquivo grande demais." });
    if (err && err.type === "entity.parse.failed") return res.status(400).json({ erro: "O arquivo não é um JSON válido." });
    log("erro interno:", err && (err.code || err.name), err && err.message && err.message.slice(0, 200));
    res.status(500).json({ erro: "Algo deu errado do nosso lado. Tente de novo em instantes." });
  });
  return app;
}
