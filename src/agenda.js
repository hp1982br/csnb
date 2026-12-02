// Agenda Preta (iniciativa do CSNB): eventos de cultura negra no DF/RIDE e de clubes sociais negros.
// O servidor consulta a API pública da Agenda Preta, guarda por alguns minutos e entrega ao portal
// só os campos que a tela usa. Regras da API: páginas de até 12 eventos e períodos de até 62 dias.

const PAGINA = 12;
const https = u => typeof u === "string" && /^https:\/\/[^\s"'<>]+$/.test(u) ? u : "";
const texto = (s, max = 240) => typeof s === "string" ? s.trim().slice(0, max) : "";
const dataOk = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
const horaOk = s => typeof s === "string" && /^\d{2}:\d{2}$/.test(s) ? s : "";
const somaDias = (iso, n) => { const d = new Date(iso + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export const VISOES = {
  // Programação do DF e da RIDE nos próximos 30 dias
  df: { dias: 30, paginas: 3, params: { uf: "DF" } },
  // Eventos de clubes sociais negros do Brasil nos próximos 60 dias
  clubes: { dias: 60, paginas: 2, params: { clubes: "1" } },
};

export function enxugar(e, base) {
  if (!e || typeof e.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(e.id)) return null;
  const fonte = Array.isArray(e.fontes) ? e.fontes.map(f => https(f && f.url)).find(Boolean) : "";
  return {
    id: e.id,
    nome: texto(e.nome, 160),
    inicio: dataOk(e.data_inicio), fim: dataOk(e.data_fim),
    hora: horaOk(e.hora_inicio), horaFim: horaOk(e.hora_fim),
    local: texto(e.local, 120), cidade: texto(e.cidade, 60), uf: texto(e.uf, 2), ra: texto(e.ra, 60),
    categoria: texto(e.categoria, 60), organizador: texto(e.organizador, 120), preco: texto(e.preco, 120),
    emCartaz: !!e.em_cartaz,
    inscricao: https(e.inscricao_url),
    fonte,
    link: base + "/?evento=" + encodeURIComponent(e.id),
  };
}

/**
 * Cliente da Agenda Preta com cache em memória.
 * opts.base: endereço da Agenda Preta · opts.fetch: fetch (injetável nos testes) · opts.ttlMs · opts.timeoutMs
 */
export function criarAgenda({ base = "https://agendapreta.heitorp.chatgpt.site", fetch: f = globalThis.fetch, ttlMs = 15 * 60e3, timeoutMs = 8000, agora = () => new Date() } = {}) {
  base = base.replace(/\/$/, "");
  const cache = new Map();
  async function buscar(visao) {
    const v = VISOES[visao];
    const hoje = agora().toISOString().slice(0, 10), fim = somaDias(hoje, v.dias);
    const eventos = [];
    let total = 0;
    for (let pagina = 1; pagina <= v.paginas; pagina++) {
      const q = new URLSearchParams({ inicio: hoje, fim, pagina: String(pagina), limite: String(PAGINA), resumo: "1", ...v.params });
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
      let r;
      try { r = await f(base + "/api/agenda?" + q, { signal: ctl.signal, headers: { accept: "application/json" } }); }
      finally { clearTimeout(t); }
      if (!r.ok) throw new Error("Agenda Preta respondeu " + r.status);
      const d = await r.json();
      total = Number(d.total_eventos) || total;
      for (const e of Array.isArray(d.eventos) ? d.eventos : []) { const x = enxugar(e, base); if (x && !eventos.some(y => y.id === x.id)) eventos.push(x); }
      if (!d.tem_mais) break;
    }
    return { eventos, total: Math.max(total, eventos.length), inicio: hoje, fim, mais: base + "/" };
  }
  return async function obter(visao) {
    if (!VISOES[visao]) throw new Error("visão desconhecida");
    const c = cache.get(visao), t = agora().getTime();
    if (c && t - c.em < ttlMs) return c.dados;
    try {
      const dados = { ...(await buscar(visao)), atualizado: new Date(t).toISOString() };
      cache.set(visao, { em: t, dados });
      return dados;
    } catch (e) {
      if (c) return { ...c.dados, desatualizado: true }; // serve o último resultado se a Agenda Preta cair
      throw e;
    }
  };
}
