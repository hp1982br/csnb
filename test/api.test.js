import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import pg from "pg";
import { criarApp } from "../src/app.js";
import { migrar } from "../src/db.js";

const URL = process.env.TEST_DATABASE_URL;
if (!URL) throw new Error("Defina TEST_DATABASE_URL para rodar os testes da API (um banco descartável).");

const pool = new pg.Pool({ connectionString: URL });
const chamadas = { codigo: [], entrar: [] };
const codigos = new Map();
const workos = {
  async createMagicAuth({ email }) { chamadas.codigo.push(email); codigos.set(email, "123456"); return { id: "ma_1" }; },
  async authenticateWithMagicAuth({ email, code, clientId }) {
    chamadas.entrar.push(email);
    assert.equal(clientId, "client_teste");
    if (codigos.get(email) !== code) { const e = new Error("invalid code"); e.status = 400; throw e; }
    codigos.delete(email);
    return { user: { id: "user_" + email, email } };
  },
};
const cfg = { producao: false, appUrl: "", adminEmails: ["diretoria@csnb.org"], cookieSeguro: false, trustProxy: "0", sessaoDias: 30, workosClientId: "client_teste" };
let srv, base;

const backup = (membros, extra = {}) => ({ app: "csnb-tesouraria", v: 2, em: "2026-12-01 10:00", S: {
  cfg: { pix: "58410502000170", nome: "CLUBE SOCIAL NEGRO BSB", cid: "BRASILIA", mens: 5000, ades: 5500, dia: 20 },
  members: membros,
  batches: [{ id: "b1", ini: "2026-06-01", fim: "2026-11-30", lines: [
    { k: "1", st: "ok", mid: "m1", dest: "contrib", amt: 5500, pd: "2026-06-05", post: "2026-06-05" },
    { k: "2", st: "ok", mid: "m1", dest: "contrib", amt: 30000, pd: "2026-07-05", post: "2026-07-05" },
    { k: "3", st: "ok", mid: "m2", dest: "contrib", amt: 5500, pd: "2026-06-05", post: "2026-06-05" }] }],
  cand: [], events: [], ag: [], manual: [], ...extra } });
const MEMBROS = [
  { id: "m1", mat: 1, n: "Marina Tavares Duarte", cpf: "11144477735", email: "Marina@Exemplo.org", tel: "61999990001", ad: "2026-06", st: "ativo" },
  { id: "m2", mat: 2, n: "Rafael Quintão Lopes", email: "rafael@exemplo.org", ad: "2026-06", st: "ativo" },
  { id: "m3", mat: 3, n: "Carla Candidata", email: "carla@exemplo.org", ad: "2026-11", st: "candidato" },
  { id: "m4", mat: 4, n: "Sem Email", email: "", ad: "2026-06", st: "ativo" },
];

class Cliente {
  constructor() { this.cookie = ""; }
  async req(metodo, path, body, cab = {}) {
    const r = await fetch(base + path, { method: metodo, headers: { "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}), ...cab }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
    const sc = r.headers.get("set-cookie"); if (sc) this.cookie = sc.split(";")[0];
    let d = null; try { d = await r.json(); } catch (_) {}
    return { status: r.status, d, cab: r.headers };
  }
  async entrar(email) {
    await this.req("POST", "/api/auth/codigo", { email });
    return this.req("POST", "/api/auth/entrar", { email, codigo: codigos.get(email.toLowerCase()) || "000000" });
  }
}

before(async () => {
  srv = criarApp({ pool, workos, cfg, log: () => {}, atrasoMinimoMs: 0 }).listen(0);
  await new Promise(r => srv.once("listening", r));
  base = "http://127.0.0.1:" + srv.address().port;
});
after(async () => { srv.close(); await pool.end(); });
beforeEach(async () => {
  await pool.query("drop schema public cascade; create schema public;");
  await migrar(pool);
  chamadas.codigo.length = 0; chamadas.entrar.length = 0; codigos.clear();
});

async function importarComoDiretoria(b = backup(MEMBROS)) {
  const adm = new Cliente();
  assert.equal((await adm.entrar("diretoria@csnb.org")).status, 200);
  const r = await adm.req("POST", "/api/admin/tesouraria/importar", b);
  assert.equal(r.status, 200, JSON.stringify(r.d));
  return { adm, r };
}

test("pedir código: mesma resposta para e-mail cadastrado ou não, e só cadastrados acionam o WorkOS", async () => {
  await importarComoDiretoria();
  chamadas.codigo.length = 0;
  const c = new Cliente();
  const a = await c.req("POST", "/api/auth/codigo", { email: "marina@exemplo.org" });
  const b = await c.req("POST", "/api/auth/codigo", { email: "estranho@exemplo.org" });
  const cand = await c.req("POST", "/api/auth/codigo", { email: "carla@exemplo.org" });
  assert.equal(a.status, 200); assert.deepEqual(a.d, b.d); assert.deepEqual(a.d, cand.d);
  assert.deepEqual(chamadas.codigo, ["marina@exemplo.org"]);
});

test("entrar: código errado é recusado; código certo abre sessão com cookie HttpOnly", async () => {
  await importarComoDiretoria();
  const c = new Cliente();
  await c.req("POST", "/api/auth/codigo", { email: "MARINA@exemplo.org " });
  const errado = await c.req("POST", "/api/auth/entrar", { email: "marina@exemplo.org", codigo: "999999" });
  assert.equal(errado.status, 401);
  const certo = await c.req("POST", "/api/auth/entrar", { email: "marina@exemplo.org", codigo: "123456" });
  assert.equal(certo.status, 200);
  const sc = certo.cab.get("set-cookie");
  assert.match(sc, /HttpOnly/i); assert.match(sc, /SameSite=Lax/i);
  const s = await c.req("GET", "/api/auth/sessao");
  assert.equal(s.d.estado, "associado"); assert.equal(s.d.diretoria, false);
});

test("associado vê só a própria situação, calculada pelo razão", async () => {
  await importarComoDiretoria();
  const c = new Cliente(); await c.entrar("marina@exemplo.org");
  const f = await c.req("GET", "/api/me/financeiro");
  assert.equal(f.status, 200);
  assert.equal(f.d.n, "Marina Tavares Duarte");
  assert.equal(f.d.mat, "CSNB-0001");
  assert.equal(f.d.publico.pix, "58410502000170");
  assert.ok(["ok", "cred"].includes(f.d.s));
  assert.ok(!JSON.stringify(f.d).includes("11144477735"), "CPF nunca vai para o associado");
  assert.ok(!JSON.stringify(f.d).includes("61999990001"), "telefone não vai para o portal");
  const adm = await c.req("GET", "/api/admin/associados");
  assert.equal(adm.status, 403);
});

test("sem sessão nada de dados; candidato não recebe código nem vê financeiro", async () => {
  await importarComoDiretoria();
  const c = new Cliente();
  assert.equal((await c.req("GET", "/api/me/financeiro")).status, 401);
  const r = await c.entrar("carla@exemplo.org");
  assert.equal(r.status, 401);
});

test("e-mail repetido em dois cadastros ativos não vincula: acesso fica em revisão", async () => {
  const m = MEMBROS.map(x => ({ ...x }));
  m[1].email = "marina@exemplo.org";
  await importarComoDiretoria(backup(m));
  const c = new Cliente();
  assert.equal((await c.entrar("marina@exemplo.org")).status, 200);
  assert.equal((await c.req("GET", "/api/auth/sessao")).d.estado, "revisao");
  assert.equal((await c.req("GET", "/api/me/financeiro")).status, 403);
});

test("importar o mesmo backup de novo é recusado; resumo conta quem não tem e-mail", async () => {
  const { adm, r } = await importarComoDiretoria();
  assert.equal(r.d.resumo.ativos, 3);
  assert.equal(r.d.resumo.semEmail, 1);
  const de_novo = await adm.req("POST", "/api/admin/tesouraria/importar", backup(MEMBROS));
  assert.equal(de_novo.status, 409);
});

test("sair encerra a sessão no servidor", async () => {
  await importarComoDiretoria();
  const c = new Cliente(); await c.entrar("marina@exemplo.org");
  const velho = c.cookie;
  await c.req("POST", "/api/auth/sair");
  const d = new Cliente(); d.cookie = velho;
  assert.equal((await d.req("GET", "/api/me/financeiro")).status, 401);
});

test("limite de tentativas: o sexto código errado seguido é bloqueado", async () => {
  await importarComoDiretoria();
  const c = new Cliente();
  await c.req("POST", "/api/auth/codigo", { email: "rafael@exemplo.org" });
  for (let i = 0; i < 5; i++) assert.equal((await c.req("POST", "/api/auth/entrar", { email: "rafael@exemplo.org", codigo: "000000" })).status, 401);
  assert.equal((await c.req("POST", "/api/auth/entrar", { email: "rafael@exemplo.org", codigo: "123456" })).status, 429);
});

test("papel concedido pela administração dá acesso à Gestão da Diretoria", async () => {
  const { adm } = await importarComoDiretoria();
  const lista = (await adm.req("GET", "/api/admin/associados")).d;
  const rafael = lista.find(x => x.nome.startsWith("Rafael"));
  assert.ok(!lista.some(x => /exemplo\.org$/.test(x.email || "") && !x.email.includes("•")), "e-mails aparecem mascarados");
  assert.equal((await adm.req("POST", "/api/admin/papeis", { person_id: rafael.id, papel: "tesouraria", conceder: true })).status, 200);
  const c = new Cliente(); await c.entrar("rafael@exemplo.org");
  const s = (await c.req("GET", "/api/auth/sessao")).d;
  assert.equal(s.diretoria, true);
  assert.equal((await c.req("GET", "/api/admin/associados")).status, 200);
  assert.equal((await c.req("POST", "/api/admin/papeis", { person_id: rafael.id, papel: "administracao", conceder: true })).status, 403);
  const au = (await adm.req("GET", "/api/admin/auditoria")).d;
  assert.ok(au.some(x => x.acao === "concedeu papel"));
  assert.ok(!JSON.stringify(au).includes("@"), "auditoria sem e-mail");
});

test("mudança vinda de outra origem ou sem JSON é recusada", async () => {
  const c = new Cliente();
  const r = await c.req("POST", "/api/auth/codigo", "email=x", { "content-type": "application/x-www-form-urlencoded" });
  assert.equal(r.status, 415);
});

test("contatos: link do grupo precisa ser https e só associado admitido o recebe", async () => {
  const { adm } = await importarComoDiretoria();
  assert.equal((await adm.req("PUT", "/api/admin/configuracoes", { wa: "61988887777", email: "dir@csnb.org", grupo: "javascript:alert(1)" })).status, 400);
  assert.equal((await adm.req("PUT", "/api/admin/configuracoes", { wa: "61988887777", email: "dir@csnb.org", grupo: "https://chat.whatsapp.com/abc" })).status, 200);
  const pub = await new Cliente().req("GET", "/api/contato");
  assert.equal(pub.d.wa, "61988887777"); assert.equal(pub.d.grupo, undefined);
  const c = new Cliente(); await c.entrar("marina@exemplo.org");
  assert.equal((await c.req("GET", "/api/me/financeiro")).d.grupo, "https://chat.whatsapp.com/abc");
});
