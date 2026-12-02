const lista = s => String(s || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);

export function carregarConfig(env = process.env) {
  const producao = env.NODE_ENV === "production";
  const cfg = {
    producao,
    porta: Number(env.PORT || 3000),
    databaseUrl: env.DATABASE_URL,
    workosApiKey: env.WORKOS_API_KEY,
    workosClientId: env.WORKOS_CLIENT_ID,
    appUrl: (env.APP_URL || env.RENDER_EXTERNAL_URL || "").replace(/\/$/, ""),
    adminEmails: lista(env.ADMIN_EMAILS),
    cookieSeguro: env.COOKIE_SECURE ? env.COOKIE_SECURE === "true" : producao,
    trustProxy: env.TRUST_PROXY ?? (producao ? "1" : "0"),
    sessaoDias: Number(env.SESSION_DAYS || 30),
    agendaUrl: env.AGENDA_PRETA_URL || "https://agendapreta.heitorp.chatgpt.site",
  };
  const faltando = [];
  if (!cfg.databaseUrl) faltando.push("DATABASE_URL");
  if (!cfg.workosApiKey) faltando.push("WORKOS_API_KEY");
  if (!cfg.workosClientId) faltando.push("WORKOS_CLIENT_ID");
  if (producao && !cfg.appUrl) faltando.push("APP_URL");
  return { cfg, faltando };
}
