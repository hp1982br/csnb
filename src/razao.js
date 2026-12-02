// Razão de competências do CSNB.
// Mesmas regras da ferramenta da Tesouraria (Especificação, seções 4, 14, 15 e 16):
// mensalidade de R$ 50 com vencimento no dia 20, adesão de R$ 55 com o mês de adesão isento,
// cobertura das competências mais antigas primeiro, sobra vira crédito, pendência só depois
// da conciliação do período e período da conta Avaas como "quitado (provisório)".
// Valores sempre em centavos.

export const pad2 = n => String(n).padStart(2, "0");
export const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const toks = s => norm(s).replace(/[^a-z ]/g, " ").split(/\s+/).filter(t => t.length > 2 && !["dos", "das"].includes(t));
export const addM = (ym, n) => { let [y, m] = ym.split("-").map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return y + "-" + pad2(m); };
const ymRange = (a, b) => { const o = []; if (!a || !b) return o; for (let x = a; x <= b && o.length < 600; x = addM(x, 1)) o.push(x); return o; };
const dL = d => d ? d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(0, 4) : "—";
export const hojeISO = (d = new Date()) => d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());

export const CFG_PADRAO = { pix: "", nome: "CLUBE SOCIAL NEGRO BSB", cid: "BRASILIA", mens: 5000, ades: 5500, dia: 20, provIni: "2024-11", provFim: "2025-04", prov: true, maxp: 0, lim: 50000 };

/** Monta o razão a partir do estado da Tesouraria (o `S` do backup). `hoje` em AAAA-MM-DD. */
export function motor(S, hoje = hojeISO()) {
  const curYM = hoje.slice(0, 7);
  S.cfg = Object.assign({}, CFG_PADRAO, S.cfg || {});
  for (const k of ["members", "batches", "cand", "events", "ag", "manual"]) S[k] = S[k] || [];
  const all = S.batches.flatMap(b => b.lines || []), LC = new Map(), due = ym => ym + "-" + pad2(S.cfg.dia);
  const addD = (d, n) => { const x = new Date(d + "T12:00:00"); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + pad2(x.getMonth() + 1) + "-" + pad2(x.getDate()); };
  const cov = (() => { const o = []; S.batches.map(b => [b.ini, b.fim]).sort((a, b) => a[0].localeCompare(b[0])).forEach(([a, b]) => { const l = o[o.length - 1]; if (l && a <= addD(l[1], 7)) { if (b > l[1]) l[1] = b; } else o.push([a, b]); }); return o; })();
  const covEnd = cov.length ? cov[cov.length - 1][1] : "", covStart = cov.length ? cov[cov.length - 1][0] : "";
  const pend = all.filter(l => l.st === "pend");

  function sug(l) {
    if (l._s) return l._s;
    let r = null;
    if (l.cpf) { const ex = S.members.filter(m => m.cpf === l.cpf || (m.acpf || []).includes(l.cpf)); if (ex.length === 1) r = { lvl: "forte", c: [ex[0].id] }; else if (ex.length > 1) r = { lvl: "ambiguo", c: ex.map(m => m.id) }; }
    if (!r && l.cpf) { const cd = S.cand.find(c => c.cpf === l.cpf && c.st === "rev"); if (cd) r = { lvl: "cand", c: [] }; }
    if (!r && l.cnpj) r = { lvl: "nenhum", c: [] };
    if (!r) {
      const pt = toks(l.payer), sc = S.members.filter(m => m.st !== "desligado").map(m => { const t = toks(m.n), hit = pt.filter(x => t.some(y => y === x || (x.length >= 4 && y.startsWith(x)))).length; return { id: m.id, s: pt.length ? hit / pt.length : 0, f: t[0] === pt[0] }; }).filter(x => x.f && x.s >= .5).sort((a, b) => b.s - a.s);
      r = sc.length === 1 ? { lvl: "provavel", c: [sc[0].id] } : sc.length > 1 ? { lvl: "ambiguo", c: sc.slice(0, 8).map(x => x.id) } : { lvl: "nenhum", c: [] };
    }
    r.sel = r.lvl === "forte" || r.lvl === "provavel" ? r.c[0] : "";
    Object.defineProperty(l, "_s", { value: r, enumerable: false, configurable: true });
    return r;
  }
  const pendIds = new Set();
  pend.forEach(l => { const s = sug(l), sel = l.sel !== undefined ? l.sel : s.sel; if (sel) pendIds.add(sel); s.c.forEach(x => pendIds.add(x)); });
  const agSt = (a, paid) => a.st === "Ativo" && paid && paid.every(Boolean) ? "Concluído" : a.st;

  function ledger(m) {
    if (LC.has(m.id)) return LC.get(m.id);
    const c = S.cfg, o = { ob: [], pays: [], credit: 0, ags: [] };
    const mine = all.filter(l => l.st === "ok" && l.mid === m.id);
    let pool = 0;
    mine.filter(l => l.dest === "contrib").forEach(l => { pool += l.amt; o.pays.push({ d: l.pd || l.post, v: l.amt, src: "Pix" }); });
    S.manual.filter(x => x.mid === m.id).forEach(x => { pool += x.v; o.pays.push({ d: x.d, v: x.v, src: "Manual" }); });
    S.ag.filter(a => a.mid === m.id).forEach(a => {
      let bal = mine.filter(l => l.dest === "acordo" && l.ag === a.id).reduce((s, l) => { o.pays.push({ d: l.pd || l.post, v: l.amt, src: "Parcela" }); return s + l.amt; }, 0);
      const paid = (a.inst || []).map(i => { if (i.mb) return true; const need = i.debt + i.cur; if (bal >= need) { bal -= need; pool += i.cur; return true; } return false; });
      pool += bal; o.ags.push({ a, paid, st: agSt(a, paid) });
    });
    const agC = new Map(); o.ags.filter(x => x.st === "Ativo" || x.st === "Concluído").forEach(x => (x.a.comps || []).forEach(cc => agC.set(cc, x.st)));
    const winCov = S.batches.some(b => b.ini <= c.provFim + "-31" && b.fim >= c.provIni + "-01");
    if (m.ad) {
      const last = m.saida && m.saida < curYM ? m.saida : curYM, obs = [];
      if (m.ad <= last) { obs.push({ c: m.ad, k: "ades", v: c.ades }); ymRange(addM(m.ad, 1), last).forEach(x => obs.push({ c: x, k: "mens", v: c.mens })); }
      for (const b of obs) {
        b.pago = 0; b.due = b.k === "ades" ? m.ad + "-01" : due(b.c);
        if (agC.has(b.c)) { b.st = agC.get(b.c) === "Concluído" ? "acq" : "acordo"; continue; }
        if (b.c >= c.provIni && b.c <= c.provFim && !winCov) { b.st = c.prov ? "prov" : "conf"; continue; }
        const t = Math.min(pool, b.v); b.pago = t; pool -= t; b.st = t >= b.v ? "ok" : b.due <= hoje ? "aberto" : "avencer";
      }
      o.ob = obs;
    }
    o.credit = pool; o.pays.sort((a, b) => a.d < b.d ? 1 : -1);
    const mp = pendIds.has(m.id);
    o.open = o.ob.filter(b => b.st === "aberto");
    o.conf = o.open.filter(b => b.due >= covStart && b.due <= covEnd && !pend.length && !mp);
    o.unc = o.open.filter(b => !o.conf.includes(b));
    o.owed = o.conf.reduce((s, b) => s + b.v - b.pago, 0);
    o.part = o.ob.find(b => b.pago > 0 && b.pago < b.v && b.st !== "ok");
    let pt = null; for (const b of o.ob) { if (["ok", "prov", "acq"].includes(b.st)) pt = b.c; else break; }
    if (pt && o.ob.length && pt === o.ob[o.ob.length - 1].c && o.credit >= c.mens) pt = addM(pt, Math.floor(o.credit / c.mens));
    o.pt = pt;
    o.act = o.ags.find(x => x.st === "Ativo");
    o.s = m.st === "desligado" ? "n" : !m.ad || mp ? "conf" : o.act ? "ac" : o.conf.length ? "pend" : o.unc.length || o.ob.some(b => b.st === "conf") ? "conf" : o.credit > 0 ? "cred" : "ok";
    LC.set(m.id, o);
    return o;
  }
  return { S, ledger, cobertura: covEnd ? "Extratos conferidos até " + dL(covEnd) : "Extratos ainda não importados" };
}

/** O que o associado vê: situação, competências, pagamentos e acordo. Sem CPF, telefone ou dados de extrato. */
export function retrato(E, m) {
  const o = E.ledger(m);
  return {
    s: o.s, owed: o.owed,
    conf: o.conf.map(b => ({ c: b.c, k: b.k, f: b.v - b.pago })),
    pt: o.pt, credit: o.credit,
    part: o.part ? { c: o.part.c, f: o.part.v - o.part.pago } : null,
    ob: o.ob.slice(-24).map(b => ({ c: b.c, k: b.k, v: b.v, p: b.pago || 0, st: b.st === "aberto" ? (o.conf.includes(b) ? "aberto" : "conf") : b.st })),
    pays: o.pays.slice(0, 24).map(p => ({ d: p.d, v: p.v, t: p.src === "Pix" ? "Pix" : p.src === "Parcela" ? "Parcela de acordo" : "Lançamento da Tesouraria" })),
    ag: o.act ? { n: (o.act.a.inst || []).length, p: o.act.paid.filter(Boolean).length } : null,
    cob: E.cobertura,
  };
}

export const STATUS_TESOURARIA = st => ({ ativo: "ativo", desligado: "desligado", candidato: "candidato" }[st || "ativo"] || "em_analise");
