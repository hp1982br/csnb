(() => {
"use strict";
/* ============ utilidades ============ */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const brl = c => ((c || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pad2 = n => String(n).padStart(2, "0");
const norm = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const ymL = ym => ym ? MES[+ym.slice(5, 7) - 1] + "/" + ym.slice(2, 4) : "—";
const dL = d => d ? String(d).slice(8, 10) + "/" + String(d).slice(5, 7) + "/" + String(d).slice(0, 4) : "—";
const dC = d => { if (!d) return "—"; const s = String(d); return s.slice(8, 10) + "/" + s.slice(5, 7) + (s.slice(0, 4) !== curYM.slice(0, 4) ? "/" + s.slice(2, 4) : ""); };
const dH = d => { if (!d) return "—"; const x = new Date(d); return x.toLocaleDateString("pt-BR") + " " + x.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }); };
const addM = (ym, n) => { let [y, m] = ym.split("-").map(Number); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return y + "-" + pad2(m); };
const now = new Date(), todayS = now.getFullYear() + "-" + pad2(now.getMonth() + 1) + "-" + pad2(now.getDate()), curYM = todayS.slice(0, 7);
const ini = n => { const w = String(n || "?").trim().split(/\s+/); return ((w[0] || "?")[0] + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase(); };
const primeiro = n => String(n || "").trim().split(/\s+/)[0];
const emailOk = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);
const waNum = s => { let d = String(s || "").replace(/\D/g, ""); if (!d) return ""; if (d.length <= 11) d = "55" + d; return d; };
const fCnpj = c => String(c).replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
const I = {
  inicio: '<path d="M4 11l8-6 8 6v8a1 1 0 0 1-1 1h-4v-5h-6v5H5a1 1 0 0 1-1-1z"/>',
  financeiro: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18M7 15h3"/>',
  carteirinha: '<rect x="3" y="5" width="18" height="14" rx="3"/><rect x="6" y="8" width="5" height="6" rx="1"/><path d="M14 9h4M14 12h4M6 16h12"/>',
  participar: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 19c0-3.3 2.7-5 6-5s6 1.7 6 5M15 14.2c3 .1 6 1.4 6 4.8"/>',
  pix: '<path d="M12 3l3.5 3.5L12 10 8.5 6.5zM12 14l3.5 3.5L12 21l-3.5-3.5zM3 12l3.5-3.5L10 12l-3.5 3.5zM14 12l3.5-3.5L21 12l-3.5 3.5z"/>',
  perfil: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/>',
  agenda: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  voltar: '<path d="M15 5l-7 7 7 7"/>',
  cadeado: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  seta: '<path d="M9 5l7 7-7 7"/>',
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const toast = (t, tit, tipo) => { const e = $("#toast"); e.className = tipo || ""; e.innerHTML = `<span class="i">${ico("ok")}</span><span><b></b><span class="tx"></span></span>`; e.querySelector("b").textContent = tit || "Pronto"; e.querySelector(".tx").textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 4000); };
async function copy(t, ok, tit) { try { await navigator.clipboard.writeText(t); toast(ok || "Copiado.", tit); } catch (e) { const ta = $("#copiar-manual"); if (ta) { ta.hidden = false; ta.value = t; ta.focus(); ta.select(); } toast("Selecione o texto e copie manualmente.", "Não deu para copiar", "conf"); } }

async function api(url, opt = {}) {
  const r = await fetch(url, { credentials: "same-origin", ...opt, headers: { "Content-Type": "application/json", ...(opt.headers || {}) } });
  let d = null; try { d = await r.json(); } catch (_) {}
  if (!r.ok) { const e = new Error((d && d.erro) || "Não foi possível falar com o servidor. Confira sua conexão."); e.status = r.status; throw e; }
  return d;
}
const post = (url, body) => api(url, { method: "POST", body: JSON.stringify(body || {}) });

/* ============ Pix copia e cola (BR Code estático) ============ */
const crc16 = s => { let c = 0xFFFF; for (let i = 0; i < s.length; i++) { c ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, "0"); };
const tlv = (i, v) => i + String(v.length).padStart(2, "0") + v;
const asc = s => norm(s).toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim();
const brcode = v => { const c = PUB(), p = tlv("00", "01") + tlv("26", tlv("00", "br.gov.bcb.pix") + tlv("01", c.pix)) + tlv("52", "0000") + tlv("53", "986") + tlv("54", (v / 100).toFixed(2)) + tlv("58", "BR") + tlv("59", asc(c.nome).slice(0, 25)) + tlv("60", asc(c.cid).slice(0, 15)) + tlv("62", tlv("05", "***")) + "6304"; return p + crc16(p); };

/* ============ estado ============ */
let SES = null, ME = null, PG = "inicio", PK = "", CONTATO = { wa: "", email: "" };
let LOGIN = { passo: "email", email: "", msg: "", erro: "", ocupado: false };
let DIR = false, DT = { aba: "importar", dados: {}, msg: "", ocupado: false, q: "" };
const PUB = () => (ME && ME.publico) || { pix: "", nome: "CLUBE SOCIAL NEGRO BSB", cid: "BRASILIA", mens: 5000, dia: 20, wa: CONTATO.wa, email: CONTATO.email };

function demoRec() {
  const ob = [], y = curYM.slice(0, 4);
  for (let m = 1; m <= 12; m++) { const c = y + "-" + pad2(m); ob.push({ c, k: "mens", v: 5000, p: m <= 9 ? 5000 : 0, st: m <= 9 ? "ok" : m <= 11 ? "aberto" : "avencer" }); }
  return { demo: true, n: "Joana Aparecida Brito", mat: "CSNB-0003", email: "joana@exemplo.org", ad: (+y - 1) + "-02", s: "pend", owed: 10000, conf: [{ c: y + "-10", k: "mens", f: 5000 }, { c: y + "-11", k: "mens", f: 5000 }], pt: y + "-09", credit: 0, part: null, ob,
    pays: [9, 8, 7, 6, 5, 4, 3, 2, 1].map(m => ({ d: y + "-" + pad2(m) + "-1" + (m % 9), v: 5000, t: "Pix" })), ag: null, grupo: "", cob: "Exemplo com dados fictícios", publico: { pix: "", nome: "CLUBE SOCIAL NEGRO BSB", cid: "BRASILIA", mens: 5000, dia: 20, wa: CONTATO.wa, email: CONTATO.email } };
}

/* ============ entrada ============ */
function contatoHTML(txt) {
  const w = waNum(CONTATO.wa), t = encodeURIComponent(txt || "Olá! Sou associado(a) do CSNB e preciso de ajuda para entrar no Meu CSNB.");
  if (!w && !CONTATO.email) return `<p class="cap" style="margin:0">Fale com a Diretoria pelos canais do Clube.</p>`;
  return `<div class="row">${w ? `<a class="btn sm sec2" href="https://wa.me/${w}?text=${t}" target="_blank" rel="noopener">Chamar no WhatsApp</a>` : ""}${CONTATO.email ? `<span class="cap">ou escreva para <b style="color:var(--ink);user-select:all">${esc(CONTATO.email)}</b></span>` : ""}</div>`;
}
const faixaLogin = `<div class="login-faixa meandro"><div class="wrap"><span class="logo" role="img" aria-label="Clube Social Negro de Brasília" style="width:64px;height:64px;margin-bottom:32px"></span><p class="grande">CSNB</p><p class="lema">Seu Clube. Seu lugar.</p></div></div>`;
function vLogin() {
  const L = LOGIN, e1 = L.passo === "email";
  const err = L.erro ? `<p class="erro-msg" id="l-err" role="alert">${esc(L.erro)}</p>` : "";
  const inv = L.erro ? 'aria-invalid="true" aria-describedby="l-err"' : "";
  return `${faixaLogin}<div class="login-folha"><div class="wrap" style="display:grid;gap:18px">
  <div><p class="passos">Passo ${e1 ? 1 : 2} de 2</p><h1 style="font:700 22px/28px var(--font-sans);margin:4px 0 4px">${e1 ? "Entrar no Meu CSNB" : "Digite o código"}</h1>
  <p class="sub">${e1 ? "Use o e-mail do seu cadastro de associado. Vamos enviar um código de acesso para ele." : esc(L.msg || "Enviamos um código para o seu e-mail.") + ` <b style="color:var(--ink)">${esc(L.email)}</b>`}</p></div>
  ${e1 ? `<form id="lf" class="card" style="display:grid;gap:14px" novalidate>
    <div class="campo ${L.erro ? "erro" : ""}"><label for="l-email">E-mail</label><input id="l-email" ${inv} type="email" autocomplete="email" inputmode="email" required value="${esc(L.email)}"></div>
    ${err}<button class="btn block" ${L.ocupado ? "disabled" : ""}>${L.ocupado ? "Enviando…" : "Enviar código"}</button></form>`
  : `<form id="cf" class="card" style="display:grid;gap:14px" novalidate>
    <div class="campo ${L.erro ? "erro" : ""}"><label for="l-cod">Código de 6 números</label><input id="l-cod" class="cod6" ${inv} inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]*" required><small>O código vale por alguns minutos e só pode ser usado uma vez.</small></div>
    ${err}<button class="btn block" ${L.ocupado ? "disabled" : ""}>${L.ocupado ? "Conferindo…" : "Entrar"}</button>
    <div class="row" style="justify-content:space-between"><button type="button" class="btn ghost sm" data-a="outroemail">${ico("voltar")} Usar outro e-mail</button><button type="button" class="btn ghost sm" data-a="reenviar">Enviar de novo</button></div></form>`}
  <div class="card" style="display:grid;gap:8px"><h3>Precisa de ajuda?</h3><p class="sub" style="font-size:15px">O código chega no e-mail do seu cadastro. Se não chegar em alguns minutos, olhe a caixa de spam ou fale com a Diretoria.</p>${contatoHTML()}</div>
  <button class="btn sec2 block" data-a="demo">Ver demonstração</button>
  <p class="cap" style="text-align:center;margin:0">Sem senha, sem rede social e sem CPF.</p></div></div>`;
}
async function pedirCodigo(email) {
  LOGIN.ocupado = true; LOGIN.erro = ""; render();
  try { const r = await post("/api/auth/codigo", { email }); LOGIN = { passo: "codigo", email, msg: "Se este e-mail estiver no cadastro, o código chega em instantes. Enviamos para", erro: "", ocupado: false }; void r; }
  catch (e) { LOGIN.erro = e.message; LOGIN.ocupado = false; }
  render(); const f = $("#l-cod") || $("#l-email"); if (f) f.focus();
}
async function entrar(codigo) {
  LOGIN.ocupado = true; LOGIN.erro = ""; render();
  try { await post("/api/auth/entrar", { email: LOGIN.email, codigo }); LOGIN = { passo: "email", email: "", msg: "", erro: "", ocupado: false }; await carregar(); }
  catch (e) { LOGIN.erro = e.message; LOGIN.ocupado = false; render(); const f = $("#l-cod"); if (f) f.focus(); }
}
function vAviso(tit, txt) {
  return `${faixaLogin}<div class="login-folha"><div class="wrap" style="display:grid;gap:18px"><div class="aviso"><span class="i">${ico("cadeado")}</span><div><b>${esc(tit)}</b><p>${esc(txt)}</p></div></div>
  <div class="card" style="display:grid;gap:8px"><h3>Fale com a Diretoria</h3>${contatoHTML("Olá! Entrei no Meu CSNB, mas meu acesso aparece como em revisão. Podem me ajudar?")}</div>
  ${SES && SES.diretoria ? `<button class="btn block" data-a="dir">Ir para Gestão da Diretoria</button>` : ""}<button class="btn sec2 block" data-a="sair">Sair</button></div></div>`;
}

/* ============ associado ============ */
const SIT = {
  ok: r => ({ k: "Minha situação", t: r.pt ? "Pago até " + ymL(r.pt) : "Em dia", p: "Você está em dia. Obrigado por fazer o Clube acontecer." }),
  cred: r => ({ k: "Minha situação", t: r.pt ? "Pago até " + ymL(r.pt) : "Em dia", p: `Você tem ${brl(r.credit)} de crédito antecipado.` }),
  conf: () => ({ k: "Minha situação", t: "Em conferência", p: "Estamos conferindo suas contribuições. Assim que a Tesouraria concluir, sua situação aparece aqui." }),
  pend: r => ({ k: "Vamos colocar tudo em dia?", t: "Faltam " + brl(r.owed), p: `Competências em aberto: ${(r.conf || []).map(b => ymL(b.c)).join(", ")}. Você pode pagar tudo de uma vez ou pedir um acordo.` }),
  ac: r => ({ k: "Acordo de regularização", t: r.ag ? `Parcela ${Math.min(r.ag.p + 1, r.ag.n)} de ${r.ag.n}` : "Em acordo", p: "Você está cumprindo seu acordo. Obrigado!" }),
};
const seloTxt = r => ({ ok: "Em dia", cred: "Em dia · crédito " + brl(r.credit), conf: "Em conferência", pend: (r.conf || []).length + " em aberto", ac: "Em acordo" }[r.s] || "—");
const selo = r => `<span class="selo ${({ ok: "s-ok", cred: "s-info", conf: "s-conf", pend: "s-pend", ac: "s-info" })[r.s] || "s-neutro"}">${esc(seloTxt(r))}</span>`;
const OBS = { ok: ["s-ok", "Quitada"], prov: ["s-ok", "Quitado (provisório)"], acq: ["s-ok", "Quitada no acordo"], acordo: ["s-info", "No acordo"], aberto: ["s-pend", "Em aberto"], conf: ["s-conf", "Em conferência"], avencer: ["s-neutro", "A vencer"] };
const proxVenc = r => { const dia = PUB().dia || 20, base = r.pt && r.pt >= curYM ? addM(r.pt, 1) : (+todayS.slice(8, 10) <= dia ? curYM : addM(curYM, 1)); return pad2(dia) + "/" + base.slice(5, 7); };
function cartaoSit(r) {
  const s = (SIT[r.s] || SIT.conf)(r), mens = PUB().mens || 5000; let pct = null;
  if (r.s === "ac" && r.ag) pct = r.ag.n ? r.ag.p / r.ag.n : 0; else if (r.part) pct = 1 - r.part.f / ((r.ob || []).find(b => b.c === r.part.c) || { v: mens }).v; else if (r.s === "ok" || r.s === "cred") pct = 1;
  return `<section class="sit" aria-label="Minha situação"><p class="k">${esc(s.k)}</p><h2 class="t">${esc(s.t)}</h2><p>${esc(s.p)}</p>${r.part && r.s !== "pend" ? `<p style="font-weight:600">Em ${ymL(r.part.c)} faltam ${brl(r.part.f)}.</p>` : ""}
  ${pct !== null ? `<div class="trilho" aria-hidden="true"><span style="width:${Math.round(pct * 100)}%"></span></div>` : ""}
  <div class="meta"><span>${esc(seloTxt(r))}</span><span>${r.s === "conf" ? "Vence todo dia " + (PUB().dia || 20) : "Próximo: " + proxVenc(r)}</span></div>
  ${r.s === "pend" ? `<button class="btn" data-a="pixsheet">Ver como pagar</button>` : ""}</section>`;
}
const atalhos = () => `<div class="atalhos">${[["financeiro", "financeiro", "Financeiro"], ["carteirinha", "carteirinha", "Carteirinha"], ["historico", "agenda", "Histórico"], ["participar", "participar", "Participar"]].map(([g, i, t]) => `<button class="atalho" data-go="${g}"><span>${ico(i)}</span>${t}</button>`).join("")}</div>`;
const listaPag = (r, n) => { const p = (r.pays || []).slice(0, n || 99); return p.length ? `<div class="lista">${p.map(x => `<div class="li"><span><b>${esc(x.t)}</b><br><span class="cap">${dC(x.d)}</span></span><span class="v"><b>${brl(x.v)}</b></span></div>`).join("")}</div>` : `<div class="card sub">Nenhum pagamento conciliado ainda.</div>`; };
function vInicio(r) {
  return `${SES && SES.diretoria && !r.demo ? `<div class="sec"><button class="card li" data-a="dir" style="border:0;background:var(--chrome);color:var(--on-chrome)"><span><b>Ir para Gestão da Diretoria</b><br><span class="cap" style="color:inherit;opacity:.8">Ambiente administrativo</span></span>${ico("seta")}</button></div>` : ""}
  <section class="sec" aria-label="Clube em Movimento"><h2>Clube em Movimento</h2><div class="abas" role="tablist"><button class="aba" role="tab" data-ag="df" aria-selected="${AG.visao === "df"}" aria-controls="agenda-lista">Agenda DF</button><button class="aba" role="tab" data-ag="clubes" aria-selected="${AG.visao === "clubes"}" aria-controls="agenda-lista">Clubes</button></div><div id="agenda-lista" role="tabpanel"></div></section>
  ${r.grupo ? `<div class="sec"><div class="card"><h3>Nossa comunidade</h3><p class="sub" style="font-size:15px;margin-bottom:12px">Grupo oficial dos associados do CSNB.</p><a class="btn sm sec2" href="${esc(r.grupo)}" target="_blank" rel="noopener">Entrar no grupo</a></div></div>` : ""}
  <div class="sec"><h2>Últimos pagamentos</h2>${listaPag(r, 3)}<button class="btn ghost" data-go="historico" style="justify-self:start">Ver histórico completo ${ico("seta")}</button></div>
  <div class="sec"><h2>Falar com a Diretoria</h2><div class="lista"><button class="li" data-go="participar" data-k="pago"><span>Já paguei e não apareceu</span>${ico("seta")}</button><button class="li" data-go="participar" data-k="ideia"><span>Tenho uma ideia</span>${ico("seta")}</button><button class="li" data-go="participar" data-k="colab"><span>Quero colaborar</span>${ico("seta")}</button></div></div>
  <p class="cap" style="text-align:center">${esc(r.cob || "")}${r.gerado ? " · atualizado em " + esc(dL(String(r.gerado).slice(0, 10))) : ""}</p>`;
}
function pixBloco(r) {
  const c = PUB(), mens = c.mens || 5000, falta = r.s === "pend" && r.owed > 0 ? r.owed : r.part ? r.part.f : 0, prev = (r.s === "ok" || r.s === "cred") && r.pt;
  const ate = v => prev ? "pago até " + ymL(addM(r.pt, Math.floor((v + (r.credit || 0)) / mens))) : "";
  if (!c.pix) return `<p class="cap" style="margin:0">A chave Pix do Clube aparece aqui assim que a Tesouraria publicar.</p>`;
  return `${falta ? `<button class="btn pix block" data-pix="${falta}">${ico("copiar")} Copiar Pix de ${brl(falta)}</button><p class="cap" style="margin:-4px 0 0;text-align:center">Valor exato do que falta</p>` : `<button class="btn pix block" data-pix="${mens}">${ico("copiar")} Copiar Pix de ${brl(mens)}</button>`}
  <div class="chips">${[[mens, "1 mês"], [mens * 3, "3 meses"], [mens * 6, "6 meses"], [mens * 12, "12 meses"]].map(([v, t]) => `<button class="chip" data-pix="${v}">${t} · ${brl(v)}<span class="cap" style="display:block;font-weight:500">${ate(v) || "&nbsp;"}</span></button>`).join("")}</div>
  <div class="li" style="padding:12px 0 0;border-top:1px solid var(--line)"><span><span class="cap">Chave Pix (CNPJ)</span><br><span class="pixchave">${esc(fCnpj(c.pix))}</span><br><span class="cap">${esc(c.nome)}</span></span><button class="btn sm sec2" data-copy="${esc(c.pix)}">Copiar chave</button></div>
  <textarea id="copiar-manual" hidden readonly rows="3" style="width:100%" aria-label="Texto para copiar"></textarea>
  <p class="cap" style="margin:0">Cole no app do seu banco. O portal não processa pagamentos: a Tesouraria confere pelo extrato, pelo CPF de quem pagou. Valor acima de um mês vira crédito.</p>`;
}
function vFinanceiro(r) {
  const c = PUB(), mens = c.mens || 5000;
  return `<div class="sec"><h2>Pagar com Pix</h2><div class="card" style="display:grid;gap:12px"><p class="sub" style="font-size:15px">Sua contribuição é de <b style="color:var(--ink)">${brl(mens)} por mês</b>, com vencimento no dia ${c.dia || 20}.</p>${pixBloco(r)}</div></div>
  <div class="sec"><div class="card" style="background:var(--info-bg);box-shadow:none"><h3 style="color:var(--info)">Recomendação do Clube: Pix Automático</h3><p style="margin:0;font-size:15px;color:var(--ink)">Para não esquecer o vencimento, prefira o Pix Automático quando o seu banco oferecer: você autoriza uma vez, acompanha os débitos e cancela quando quiser.</p></div></div>
  <div class="sec"><h2>Consultar e avisar</h2><div class="lista"><button class="li" data-go="historico"><span>Histórico de pagamentos e competências</span>${ico("seta")}</button><button class="li" data-go="participar" data-k="pago"><span>Já paguei e não apareceu</span>${ico("seta")}</button>${r.s === "pend" ? `<button class="li" data-go="participar" data-k="acordo"><span>Quero um acordo de regularização</span>${ico("seta")}</button>` : ""}</div></div>`;
}
function vHistorico(r) {
  const ob = (r.ob || []).slice().reverse();
  return `<div class="sec"><h2>Competências</h2><p class="sub" style="font-size:15px">Cada mês de contribuição e como ele está. Quem está em conferência não é tratado como devedor.</p>
  ${ob.length ? `<div class="lista">${ob.map(b => { const s = OBS[b.st] || OBS.conf, f = b.v - (b.p || 0); return `<div class="li"><span><b>${b.k === "ades" ? "Adesão · " : ""}${ymL(b.c)}</b><br><span class="cap">${brl(b.v)}${b.p > 0 && b.p < b.v ? " · faltam " + brl(f) : ""}</span></span><span class="selo ${s[0]}">${s[1]}</span></div>`; }).join("")}</div>` : `<div class="card sub">Seu mês de adesão ainda está sendo confirmado pela Tesouraria.</div>`}</div>
  <div class="sec"><h2>Pagamentos recebidos</h2>${listaPag(r)}</div>
  ${r.credit > 0 ? `<div class="sec"><div class="card"><b>Crédito antecipado: ${brl(r.credit)}</b><p class="sub" style="font-size:15px">É usado automaticamente nas próximas competências.</p></div></div>` : ""}`;
}
const nomeCart = n => { const w = String(n).trim().split(/\s+/); return w.length > 1 ? w[0] + " " + w[w.length - 1] : w[0]; };
const cartHTML = r => `<div class="cart meandro" role="img" aria-label="Carteirinha de ${esc(r.n)}, matrícula ${esc(r.mat)}"><div class="clube">Clube Social Negro<b>de Brasília</b></div><div class="foto" aria-hidden="true"></div>
 <div class="base"><div><p class="nome">${esc(nomeCart(r.n))}</p><p class="mat" style="margin:4px 0 0">Associado(a) desde ${esc(ymL(r.ad))}</p><p class="mat" style="margin:0">Matrícula ${esc(r.mat)}</p></div><span class="sig">CSNB</span></div></div>`;
const vCarteirinha = r => `<div class="sec" style="justify-items:center;text-align:center">${selo(r)}<p class="cap" style="margin:0;max-width:340px">Documento digital do Clube. Não substitui documento de identidade e não mostra seu CPF.</p></div>`;
const PART = {
  pago: { t: "Já paguei e não apareceu", d: "Conte quando e como você pagou. A Tesouraria confere no extrato.", f: [["Competência", "sel"], ["Quando e de que conta você pagou?", "area"]] },
  acordo: { t: "Quero um acordo de regularização", d: "A Diretoria analisa e propõe as condições. A simulação não é contrato: você só aceita depois da proposta aprovada.", f: [["Como prefere pagar?", "pg"], ["Observações", "area0"]] },
  ideia: { t: "Tenho uma ideia", d: "Projetos, eventos, parcerias: o Clube é feito por quem participa.", f: [["Título", "txt"], ["Tema", "tema"], ["Conte sua ideia", "area"], ["Que apoio seria preciso?", "txt0"]] },
  colab: { t: "Quero colaborar", d: "Diga como pode apoiar e quando tem disponibilidade.", f: [["Como você pode apoiar?", "area"], ["Sua disponibilidade", "txt0"]] },
  dados: { t: "Corrigir meus dados", d: "Mudou de e-mail ou telefone? Avise a Diretoria.", f: [["O que precisa corrigir?", "area"]] },
};
function vParticipar(r) {
  const k = PK;
  if (!k || !PART[k]) return `<div class="sec"><p class="sub" style="font-size:15px">Escreva aqui e envie pelo WhatsApp da Diretoria.</p><div class="lista">${Object.entries(PART).filter(([x]) => x !== "acordo" || r.s === "pend").map(([x, p]) => `<button class="li" data-go="participar" data-k="${x}"><span><b>${p.t}</b><br><span class="cap">${p.d}</span></span>${ico("seta")}</button>`).join("")}</div></div>`;
  const p = PART[k], ms = (r.ob || []).filter(b => !["ok", "prov", "acq"].includes(b.st)).map(b => b.c);
  return `<div class="sec"><h2>${p.t}</h2><p class="sub" style="font-size:15px">${p.d}</p>
  <form id="pf" class="card" style="display:grid;gap:14px" data-k="${k}">${p.f.map(([l, t], i) => `<div class="campo"><label for="pf${i}">${l}</label>${t === "sel" ? `<select id="pf${i}">${(ms.length ? ms : [curYM]).map(c => `<option>${ymL(c)}</option>`).join("")}</select>` : t === "pg" ? `<select id="pf${i}"><option>À vista</option><option>Parcelado</option></select>` : t === "tema" ? `<select id="pf${i}"><option>Cultura</option><option>Educação</option><option>Saúde</option><option>Economia</option><option>Outro</option></select>` : t.startsWith("area") ? `<textarea id="pf${i}" ${t === "area" ? "required" : ""}></textarea>` : `<input id="pf${i}" ${t === "txt" ? "required" : ""}>`}</div>`).join("")}
  <button class="btn block">Montar mensagem</button></form><div id="pmsg"></div></div>`;
}
function montar(e) {
  e.preventDefault(); const f = e.target, k = f.dataset.k, p = PART[k], r = ME;
  const linhas = [...f.querySelectorAll("input,select,textarea")].map((x, i) => x.value.trim() ? p.f[i][0] + ": " + x.value.trim() : "").filter(Boolean);
  const txt = `Olá, Diretoria do CSNB! Sou ${r.n} (${r.mat}).\n${p.t}${k === "acordo" && r.owed ? " (em aberto: " + brl(r.owed) + ")" : ""}\n${linhas.join("\n")}`;
  const w = waNum(PUB().wa);
  $("#pmsg").innerHTML = `<div class="card" style="display:grid;gap:12px"><h3>Sua mensagem</h3><textarea readonly rows="6" id="copiar-manual" style="width:100%;font:400 15px/22px var(--font-sans);border:1.5px solid var(--line);border-radius:var(--r-md);padding:12px;background:var(--bg);color:var(--ink)">${esc(txt)}</textarea>
  <div class="row">${w ? `<a class="btn" href="https://wa.me/${w}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Enviar pelo WhatsApp</a>` : ""}<button class="btn sec2" data-copy="${esc(txt)}">${ico("copiar")} Copiar</button></div>
  ${PUB().email ? `<p class="cap" style="margin:0">Prefere e-mail? Cole a mensagem e envie para <b style="color:var(--ink);user-select:all">${esc(PUB().email)}</b>.</p>` : ""}<p class="cap" style="margin:0">O envio acontece no seu WhatsApp ou e-mail. Confira lá se a mensagem saiu.</p></div>`;
  $("#pmsg").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth", block: "start" });
}
const vPerfil = () => `<div class="sec"><div class="lista"><button class="li" data-go="carteirinha"><span>Minha carteirinha</span>${ico("seta")}</button><button class="li" data-go="participar" data-k="dados"><span>Corrigir meus dados</span>${ico("seta")}</button>${SES && SES.diretoria && !ME.demo ? `<button class="li" data-a="dir"><span>Gestão da Diretoria</span>${ico("seta")}</button>` : ""}</div></div>
 <div class="sec"><div class="card"><h3>Privacidade</h3><p class="sub" style="font-size:15px">Você vê só os seus dados. O portal não mostra CPF, e o que você escreve para a Diretoria sai pelo seu WhatsApp ou e-mail, sem ficar guardado aqui.</p></div></div>
 <button class="btn sec2 block" data-a="sair">Sair</button>`;
const NAV = [["inicio", "inicio", "Início"], ["financeiro", "financeiro", "Financeiro"], ["pix", "pix", ""], ["participar", "participar", "Participar"], ["perfil", "perfil", "Perfil"]];
const PAI = { historico: "financeiro", carteirinha: "inicio" };
function vApp() {
  const r = ME, pg = PG, v = { inicio: vInicio, financeiro: vFinanceiro, historico: vHistorico, carteirinha: vCarteirinha, participar: vParticipar, perfil: vPerfil }[pg] || vInicio, cur = PAI[pg] || pg;
  const tit = { inicio: `Que bom ter você aqui, ${primeiro(r.n)}!`, financeiro: "Financeiro", historico: "Histórico", carteirinha: "Minha carteirinha", participar: "Participar", perfil: r.n }[pg];
  const volta = pg === "participar" && PK ? ["participar", "Participar"] : PAI[pg] ? [PAI[pg], PAI[pg] === "financeiro" ? "Financeiro" : "Início"] : ["inicio", "Início"];
  const extra = pg === "inicio" ? cartaoSit(r) + atalhos() : pg === "financeiro" ? cartaoSit(r) : pg === "carteirinha" ? cartHTML(r) : pg === "perfil" ? `<p style="margin:0;opacity:.85">${esc(r.mat)} · ${esc(r.email)}</p>` : "";
  return `${r.demo ? `<div class="demo">Demonstração com dados fictícios · <button class="btn ghost sm" style="min-height:28px;color:inherit;text-decoration:underline" data-a="sairdemo">sair</button></div>` : ""}
  <div class="faixa"><div class="wrap" style="display:grid;gap:16px"><div class="topo">${pg === "inicio" ? `<span class="logo" role="img" aria-label="Clube Social Negro de Brasília"></span>` : `<button class="voltar" data-go="${volta[0]}">${ico("voltar")} ${volta[1]}</button>`}<button class="av" data-go="perfil" aria-label="Meu perfil">${esc(ini(r.n))}</button></div>
  <h1 class="ola">${esc(tit)}</h1>${extra}</div></div>
  <main class="folha"><div class="alca" aria-hidden="true"></div><div class="wrap">${v(r)}</div></main>
  <nav class="nav" aria-label="Navegação principal">${NAV.map(([k, i, t]) => k === "pix" ? `<button class="pixb" data-a="pixsheet" aria-label="Pagar com Pix">${ico("pix")}</button>` : `<button data-go="${k}" ${cur === k ? 'aria-current="page"' : ""}>${ico(i)}${t}</button>`).join("")}</nav>
  <dialog id="pixsheet" class="folha-pix" aria-labelledby="pixsheet-t"><div class="alca" aria-hidden="true"></div><div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><h2 id="pixsheet-t" style="font:700 19px/26px var(--font-sans);margin:0">Pagar com Pix</h2><button class="btn ghost sm" data-a="fechasheet">Fechar</button></div>${pixBloco(r)}</dialog>`;
}

/* ============ Agenda Preta (ItemAgenda) ============ */
const AG = { visao: "df", dados: {}, erro: {}, aberto: false };
const VOU_KEY = "csnb-vou";
const lerVou = () => { try { return new Set(JSON.parse(localStorage.getItem(VOU_KEY) || "[]")); } catch (_) { return new Set(); } };
const salvarVou = s => { try { localStorage.setItem(VOU_KEY, JSON.stringify([...s].slice(-100))); } catch (_) {} };
function agendaDemo() {
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.getFullYear() + "-" + pad2(x.getMonth() + 1) + "-" + pad2(x.getDate()); };
  return { eventos: [
    { id: "demo-1", nome: "Roda de conversa", inicio: d(4), hora: "19:00", local: "Sede do Clube", link: "" },
    { id: "demo-2", nome: "Confraternização de fim de ano", inicio: d(11), hora: "18:00", local: "Sede do Clube", preco: "Ingresso R$ 40,00", link: "" } ], total: 2, mais: "" };
}
function itemAgenda(e, vou) {
  const ref = e.inicio && e.inicio > todayS ? e.inicio : todayS, dia = ref.slice(8, 10), mes = MES[+ref.slice(5, 7) - 1];
  const quando = [e.hora ? e.hora.replace(":", "h").replace("h00", "h") : "", e.fim && e.fim > ref ? "até " + dC(e.fim) : ""].filter(Boolean).join(" · ");
  const onde = [e.local, e.uf && e.uf !== "DF" ? e.cidade + "/" + e.uf : ""].filter(Boolean).join(" · ");
  const sim = vou.has(e.id), titulo = e.link ? `<a href="${esc(e.link)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">${esc(e.nome)}</a>` : esc(e.nome);
  return `<li class="item"><div class="data" aria-hidden="true"><b>${dia}</b><small>${mes}</small></div><div class="txt"><b>${titulo}</b><small>${esc([onde, quando].filter(Boolean).join(" · "))}</small>${e.preco ? `<small>${esc(e.preco)}</small>` : ""}</div>
  <button class="btn sm ${sim ? "" : "sec2"}" data-vou="${esc(e.id)}" aria-pressed="${sim}">${sim ? "Vou" : "Quero ir"}</button></li>`;
}
function pintarAgenda() {
  const box = $("#agenda-lista"); if (!box) return;
  document.querySelectorAll("[data-ag]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.ag === AG.visao)));
  const d = ME && ME.demo ? agendaDemo() : AG.dados[AG.visao], err = AG.erro[AG.visao];
  if (err) { box.innerHTML = `<p class="sub" style="font-size:15px">${esc(err)}</p>`; return; }
  if (!d) { box.innerHTML = `<p class="cap">Carregando a programação…</p>`; return; }
  if (!d.eventos.length) { box.innerHTML = `<p class="sub" style="font-size:15px">${AG.visao === "df" ? "Nenhum evento no DF e na RIDE nos próximos 30 dias." : "Nenhum evento de clubes sociais negros nos próximos 60 dias."}</p>${d.mais ? `<a class="btn ghost sm" href="${esc(d.mais)}" target="_blank" rel="noopener">Abrir a Agenda Preta ${ico("seta")}</a>` : ""}`; return; }
  const vou = lerVou(), lista = AG.aberto ? d.eventos : d.eventos.slice(0, 4);
  box.innerHTML = `<ul class="itens">${lista.map(e => itemAgenda(e, vou)).join("")}</ul>
  <div class="row" style="justify-content:space-between">${d.eventos.length > 4 ? `<button class="btn ghost sm" data-a="agmais">${AG.aberto ? "Mostrar menos" : "Ver os " + d.eventos.length + " eventos"}</button>` : "<span></span>"}${d.mais ? `<a class="btn ghost sm" href="${esc(d.mais)}" target="_blank" rel="noopener">Agenda Preta ${ico("seta")}</a>` : ""}</div>
  <p class="cap" style="margin:0">${ME && ME.demo ? "Eventos de exemplo." : "Da Agenda Preta, iniciativa do CSNB. Confira nos canais oficiais: eventos podem mudar."}${d.desatualizado ? " Mostrando a última versão carregada." : ""}</p>`;
}
async function carregarAgenda(visao) {
  AG.visao = visao; pintarAgenda();
  if (ME && ME.demo) return;
  if (AG.dados[visao] || AG.erro[visao]) return;
  try { AG.dados[visao] = await api("/api/agenda?visao=" + visao); delete AG.erro[visao]; }
  catch (e) { AG.erro[visao] = e.status === 401 ? "Entre novamente para ver a agenda." : e.message; }
  if (AG.visao === visao) pintarAgenda();
}

/* ============ Diretoria ============ */
const SITD = { ok: ["s-ok", "Em dia"], cred: ["s-info", "Em dia · crédito"], conf: ["s-conf", "Em conferência"], pend: ["s-pend", "Em aberto"], ac: ["s-info", "Em acordo"] };
const STATUS = { ativo: "Ativo", desligado: "Desligado", candidato: "Candidato", em_analise: "Em análise", vinculo_em_revisao: "Vínculo em revisão" };
const PAPEL = { administracao: "Administração", tesouraria: "Tesouraria", projetos: "Projetos", comunicacao: "Comunicação" };
const temPapel = (...p) => SES && SES.papeis.some(x => p.includes(x));
async function carregarDir(aba) {
  DT.aba = aba; DT.msg = ""; render();
  try {
    if (aba === "importar") DT.dados.imp = await api("/api/admin/tesouraria/importacoes");
    if (aba === "associados") DT.dados.as = await api("/api/admin/associados");
    if (aba === "contatos") DT.dados.cfg = await api("/api/admin/configuracoes");
    if (aba === "papeis") { DT.dados.pa = await api("/api/admin/papeis"); DT.dados.as = DT.dados.as || await api("/api/admin/associados"); }
    if (aba === "auditoria") DT.dados.au = await api("/api/admin/auditoria");
  } catch (e) { DT.msg = e.message; }
  render();
}
function vDir() {
  const abas = [["importar", "Importar"], ["associados", "Associados"], ["contatos", "Contatos"], ...(temPapel("administracao") ? [["papeis", "Papéis"]] : []), ...(temPapel("administracao", "tesouraria") ? [["auditoria", "Auditoria"]] : [])];
  const d = DT.dados; let corpo = "";
  if (DT.aba === "importar") {
    const ult = (d.imp || [])[0];
    corpo = `<div class="card" style="display:grid;gap:12px"><h3>Atualizar a situação dos associados</h3>
    <p class="sub" style="font-size:15px">Na Tesouraria, abra Configurações e use <b style="color:var(--ink)">Backup completo (JSON)</b>. Depois escolha o arquivo aqui. O servidor calcula a situação de cada associado com as mesmas regras da Tesouraria e guarda só o que o associado precisa ver: nada de CPF ou extratos.</p>
    ${temPapel("administracao", "tesouraria") ? `<div class="row"><label class="btn" for="bkf" style="cursor:pointer">${DT.ocupado ? "Importando…" : "Escolher backup"}</label><input type="file" id="bkf" accept=".json,application/json" hidden ${DT.ocupado ? "disabled" : ""}></div>` : `<p class="cap">Só a Tesouraria e a Administração importam backups.</p>`}</div>
    ${ult ? `<div class="card" style="display:grid;gap:8px"><h3>Última importação</h3><p class="sub" style="font-size:15px">${dH(ult.enviado_em)} · backup de ${esc(ult.backup_em || "data desconhecida")}</p>${resumoHTML(ult.resumo)}</div>` : ""}
    ${(d.imp || []).length > 1 ? `<div class="sec"><h2>Importações anteriores</h2><div class="lista">${d.imp.slice(1, 12).map(x => `<div class="li"><span>${dH(x.enviado_em)}</span><span class="cap">${x.resumo.ativos} ativos</span></div>`).join("")}</div></div>` : ""}`;
  } else if (DT.aba === "associados") {
    const q = norm(DT.q), l = (d.as || []).filter(x => !q || norm(x.nome + " " + (x.matricula || "")).includes(q));
    corpo = `<div class="campo"><label for="d-q">Buscar</label><div class="busca">${ico("busca")}<input id="d-q" type="search" value="${esc(DT.q)}" placeholder="Nome ou matrícula"></div></div>
    <div class="tabela"><table><thead><tr><th>Associado</th><th>Cadastro</th><th>Situação</th><th>E-mail</th><th></th></tr></thead><tbody>${l.map(x => { const s = SITD[x.situacao]; return `<tr><td><b>${esc(x.nome)}</b><br><span class="cap">${esc(x.matricula || "sem matrícula")}</span></td><td>${esc(STATUS[x.status] || x.status)}</td><td>${s ? `<span class="selo ${s[0]}">${x.situacao === "pend" ? x.n_aberto + " em aberto" : s[1]}</span>${x.situacao === "pend" ? `<br><span class="cap">${brl(x.em_aberto)}</span>` : ""}` : "—"}</td><td>${x.email ? esc(x.email) + (x.verificado_em ? `<br><span class="cap">já entrou</span>` : "") : `<span class="selo s-conf">Sem e-mail</span>`}</td><td><button class="btn sm sec2" data-esp="${esc(x.id)}">Ver como associado</button></td></tr>`; }).join("") || `<tr><td colspan="5" class="sub">Nenhum associado. Importe o backup da Tesouraria.</td></tr>`}</tbody></table></div>
    <p class="cap">Associado sem e-mail no cadastro não consegue entrar. Complete o e-mail na Tesouraria e importe de novo.</p><div id="espelho"></div>`;
  } else if (DT.aba === "contatos") {
    const c = (d.cfg && d.cfg.contatos) || {}, p = (d.cfg && d.cfg.pix) || {};
    corpo = `<form id="cof" class="card" style="display:grid;gap:12px"><h3>Contatos da Diretoria</h3>
    <div class="campo"><label for="c-wa">WhatsApp da Diretoria (com DDD)</label><input id="c-wa" inputmode="tel" value="${esc(c.wa || "")}" placeholder="(61) 90000-0000"><small>Recebe avisos de pagamento, pedidos de acordo, ideias e colaborações.</small></div>
    <div class="campo"><label for="c-em">E-mail da Diretoria</label><input id="c-em" type="email" value="${esc(c.email || "")}"></div>
    <div class="campo"><label for="c-gr">Link do grupo oficial</label><input id="c-gr" type="url" value="${esc(c.grupo || "")}" placeholder="https://chat.whatsapp.com/…"><small>Só associados admitidos veem este link.</small></div>
    ${temPapel("administracao", "comunicacao") ? `<button class="btn">Salvar contatos</button>` : `<p class="cap">Só Administração e Comunicação alteram os contatos.</p>`}</form>
    <div class="card"><h3>Pix do Clube</h3><p class="sub" style="font-size:15px">${p.pix ? `Chave ${esc(fCnpj(p.pix))} · ${esc(p.nome || "")} · mensalidade ${brl(p.mens)} · vencimento dia ${esc(p.dia)}` : "Ainda não definido."} Vem do backup da Tesouraria.</p></div>`;
  } else if (DT.aba === "papeis") {
    const pa = (d.pa && d.pa.papeis) || [], as = (d.as || []).filter(x => x.status === "ativo");
    corpo = `<div class="card" style="display:grid;gap:12px"><h3>Quem acessa a Gestão da Diretoria</h3><p class="sub" style="font-size:15px">O papel é concedido a um associado já cadastrado. Ele entra com o próprio e-mail e o código do WorkOS, como qualquer associado.</p>
    <div class="lista">${pa.map(x => `<div class="li"><span><b>${esc(x.nome)}</b><br><span class="cap">${esc(PAPEL[x.papel] || x.papel)}</span></span><button class="btn sm sec2" data-papel="${esc(x.person_id)}|${esc(x.papel)}|0">Retirar</button></div>`).join("") || `<div class="li sub">Nenhum papel concedido ainda.</div>`}</div>
    ${d.pa && d.pa.bootstrap.length ? `<p class="cap" style="margin:0">Administração inicial definida no servidor (ADMIN_EMAILS): ${d.pa.bootstrap.map(esc).join(", ")}</p>` : ""}</div>
    <form id="paf" class="card" style="display:grid;gap:12px"><h3>Conceder papel</h3><div class="campo"><label for="p-pes">Associado</label><select id="p-pes">${as.map(x => `<option value="${esc(x.id)}">${esc(x.nome)}${x.matricula ? " · " + esc(x.matricula) : ""}</option>`).join("")}</select></div>
    <div class="campo"><label for="p-pap">Papel</label><select id="p-pap">${Object.entries(PAPEL).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div><button class="btn" ${as.length ? "" : "disabled"}>Conceder</button></form>`;
  } else if (DT.aba === "auditoria") {
    corpo = `<div class="card"><p class="sub" style="font-size:15px;margin-bottom:10px">Ações que mudam dados ou mostram dados de associados. CPF e e-mails não são gravados aqui.</p><div class="lista">${(d.au || []).map(x => `<div class="li"><span><b>${esc(x.acao)}</b><br><span class="cap">${esc(x.quem.length === 36 ? "pessoa " + x.quem.slice(0, 8) : x.quem)}${x.entidade ? " · " + esc(x.entidade) : ""}</span></span><span class="cap v">${dH(x.em)}</span></div>`).join("") || `<div class="li sub">Sem registros.</div>`}</div></div>`;
  }
  return `<div class="faixa" style="padding-bottom:56px"><div class="wrap" style="display:grid;gap:12px"><div class="topo"><span class="logo" role="img" aria-label="Clube Social Negro de Brasília"></span><div class="row">${ME ? `<button class="voltar" data-a="fora">${ico("voltar")} Meu CSNB</button>` : ""}<button class="voltar" data-a="sair">Sair</button></div></div><h1 class="ola">Gestão da Diretoria</h1><p style="margin:0;opacity:.85">${esc((SES.papeis || []).map(p => PAPEL[p] || p).join(" · "))}</p></div></div>
  <main class="folha"><div class="alca" aria-hidden="true"></div><div class="wrap" style="display:grid;gap:16px;max-width:900px"><div class="abas" role="tablist" aria-label="Áreas da Diretoria">${abas.map(([k, t]) => `<button class="aba" role="tab" aria-selected="${DT.aba === k}" data-aba="${k}">${t}</button>`).join("")}</div>
  ${DT.msg ? `<p class="erro-msg" role="alert">${esc(DT.msg)}</p>` : ""}${corpo}</div></main>`;
}
function resumoHTML(r) {
  if (!r) return "";
  const s = r.situacao || {};
  return `<div class="lista"><div class="li"><span>Associados ativos com acesso ao portal</span><b class="v">${r.ativos}</b></div><div class="li"><span>Em dia</span><b class="v">${(s.ok || 0) + (s.cred || 0)}</b></div><div class="li"><span>Em conferência</span><b class="v">${s.conf || 0}</b></div><div class="li"><span>Com pendência confirmada</span><b class="v">${s.pend || 0}</b></div><div class="li"><span>Em acordo</span><b class="v">${s.ac || 0}</b></div><div class="li"><span>Cadastros sem e-mail (não conseguem entrar)</span><b class="v">${r.semEmail}</b></div>${r.emailRepetido ? `<div class="li"><span>E-mail repetido em mais de um cadastro (vínculo em revisão)</span><b class="v">${r.emailRepetido}</b></div>` : ""}${r.foraDoBackup ? `<div class="li"><span>Cadastros do portal que não vieram neste backup</span><b class="v">${r.foraDoBackup}</b></div>` : ""}</div>`;
}
async function importar(f) {
  DT.ocupado = true; DT.msg = ""; render();
  try {
    const txt = await f.text(); JSON.parse(txt);
    const r = await api("/api/admin/tesouraria/importar", { method: "POST", body: txt });
    toast(`${r.resumo.ativos} associados atualizados.`, "Backup importado");
    DT.dados.imp = await api("/api/admin/tesouraria/importacoes");
  } catch (e) { DT.msg = e instanceof SyntaxError ? "O arquivo não é um JSON válido." : e.message; }
  DT.ocupado = false; render();
}
async function espelho(id) {
  try {
    const x = await api("/api/admin/associados/" + encodeURIComponent(id) + "/espelho"), r = x.dados || { s: "conf", ob: [], pays: [] };
    const box = $("#espelho"); if (!box) return;
    box.innerHTML = `<div class="card" style="display:grid;gap:12px"><div class="row" style="justify-content:space-between"><h3>${esc(x.nome)} · visão do associado</h3><button class="btn ghost sm" data-a="fechaesp">Fechar</button></div>${selo(r)}<p class="sub" style="font-size:15px">${esc((SIT[r.s] || SIT.conf)(r).t)}${r.owed ? " · em aberto " + brl(r.owed) : ""}</p>${vHistorico(r)}</div>`;
    box.scrollIntoView({ block: "start" });
  } catch (e) { toast(e.message, "Não foi possível abrir", "conf"); }
}

/* ============ fluxo principal ============ */
async function carregar() {
  try { SES = await api("/api/auth/sessao"); } catch (e) { SES = { logado: false }; }
  ME = null; DIR = false;
  if (SES.logado && SES.estado === "associado") { try { ME = await api("/api/me/financeiro"); } catch (e) { ME = null; } }
  if (SES.logado && !ME && SES.diretoria) { DIR = true; await carregarDir("importar"); return; }
  PG = "inicio"; render(); scrollTo(0, 0);
}
function render() {
  const app = $("#app");
  if (DIR && SES && SES.logado) app.innerHTML = vDir();
  else if (ME) app.innerHTML = vApp();
  else if (SES && SES.logado && SES.estado !== "associado") app.innerHTML = vAviso(SES.estado === "candidato" ? "Seu cadastro está em análise" : SES.estado === "sem_cadastro" ? "Não encontramos seu cadastro de associado" : "Seu acesso está em revisão", SES.estado === "candidato" ? "Assim que a Diretoria aprovar sua adesão, sua carteirinha e sua situação aparecem aqui." : "A Diretoria precisa confirmar qual cadastro é o seu. Fale com ela pelos canais abaixo.");
  else app.innerHTML = vLogin();
  const lf = $("#lf"); if (lf) lf.onsubmit = e => { e.preventDefault(); const em = $("#l-email").value.trim().toLowerCase(); LOGIN.email = em; if (!emailOk(em)) { LOGIN.erro = "Confira o e-mail: ele precisa ter @ e domínio."; render(); $("#l-email").focus(); return; } pedirCodigo(em); };
  const cf = $("#cf"); if (cf) cf.onsubmit = e => { e.preventDefault(); const c = $("#l-cod").value.replace(/\D/g, ""); if (c.length !== 6) { LOGIN.erro = "Digite os 6 números do código."; render(); $("#l-cod").focus(); return; } entrar(c); };
  const pf = $("#pf"); if (pf) pf.onsubmit = montar;
  if ($("#agenda-lista")) carregarAgenda(AG.visao);
  const bk = $("#bkf"); if (bk) bk.onchange = e => e.target.files[0] && importar(e.target.files[0]);
  const dq = $("#d-q"); if (dq) dq.oninput = e => { DT.q = e.target.value; const p = e.target.selectionStart; render(); const n = $("#d-q"); n.focus(); n.setSelectionRange(p, p); };
  const cof = $("#cof"); if (cof) cof.onsubmit = async e => { e.preventDefault(); try { await api("/api/admin/configuracoes", { method: "PUT", body: JSON.stringify({ wa: $("#c-wa").value, email: $("#c-em").value, grupo: $("#c-gr").value }) }); toast("Os associados já veem os novos contatos.", "Contatos salvos"); carregarDir("contatos"); } catch (er) { DT.msg = er.message; render(); } };
  const paf = $("#paf"); if (paf) paf.onsubmit = async e => { e.preventDefault(); try { await post("/api/admin/papeis", { person_id: $("#p-pes").value, papel: $("#p-pap").value, conceder: true }); toast("A pessoa já pode entrar na Gestão da Diretoria.", "Papel concedido"); carregarDir("papeis"); } catch (er) { DT.msg = er.message; render(); } };
}
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-go],[data-a],[data-pix],[data-copy],[data-aba],[data-esp],[data-papel],[data-ag],[data-vou]"); if (!t || t.disabled) return; const d = t.dataset;
  if (d.go) { const s = $("#pixsheet"); if (s && s.open) s.close(); PG = d.go; PK = d.k || ""; render(); scrollTo(0, 0); return; }
  if (d.pix) { copy(brcode(+d.pix), "Cole no app do seu banco para pagar " + brl(+d.pix) + ".", "Pix copiado"); return; }
  if (d.copy !== undefined) { copy(d.copy, d.copy.length < 20 ? "Cole no app do seu banco." : "Agora é só colar onde quiser.", d.copy.length < 20 ? "Chave Pix copiada" : "Mensagem copiada"); return; }
  if (d.ag) { AG.aberto = false; return carregarAgenda(d.ag); }
  if (d.vou) { const s = lerVou(); s.has(d.vou) ? s.delete(d.vou) : s.add(d.vou); salvarVou(s); pintarAgenda(); if (s.has(d.vou)) toast("Guardamos neste aparelho. Confira os detalhes no link do evento.", "Você vai"); return; }
  if (d.aba) return carregarDir(d.aba);
  if (d.esp) return espelho(d.esp);
  if (d.papel) { const [pid, pap] = d.papel.split("|"); try { await post("/api/admin/papeis", { person_id: pid, papel: pap, conceder: false }); toast("Papel retirado.", "Pronto"); carregarDir("papeis"); } catch (er) { DT.msg = er.message; render(); } return; }
  const a = d.a;
  if (a === "demo") { ME = demoRec(); PG = "inicio"; render(); scrollTo(0, 0); }
  else if (a === "sairdemo") { ME = null; render(); scrollTo(0, 0); }
  else if (a === "sair") { try { await post("/api/auth/sair"); } catch (_) {} SES = { logado: false }; ME = null; DIR = false; AG.dados = {}; AG.erro = {}; LOGIN = { passo: "email", email: "", msg: "", erro: "", ocupado: false }; render(); scrollTo(0, 0); }
  else if (a === "outroemail") { LOGIN = { passo: "email", email: LOGIN.email, msg: "", erro: "", ocupado: false }; render(); }
  else if (a === "reenviar") pedirCodigo(LOGIN.email);
  else if (a === "pixsheet") { const s = $("#pixsheet"); if (s && !s.open) s.showModal(); }
  else if (a === "fechasheet") { const s = $("#pixsheet"); if (s) s.close(); }
  else if (a === "dir") { DIR = true; carregarDir(DT.aba || "importar"); scrollTo(0, 0); }
  else if (a === "fora") { DIR = false; render(); scrollTo(0, 0); }
  else if (a === "agmais") { AG.aberto = !AG.aberto; pintarAgenda(); }
  else if (a === "fechaesp") { const b = $("#espelho"); if (b) b.innerHTML = ""; }
});
api("/api/contato").then(c => { CONTATO = c; if (!SES || !SES.logado) render(); }).catch(() => {});
carregar();
})();
