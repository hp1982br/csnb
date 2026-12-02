import { WorkOS } from "@workos-inc/node";
import { carregarConfig } from "./config.js";
import { criarPool, migrar } from "./db.js";
import { criarApp } from "./app.js";
import { criarAgenda } from "./agenda.js";

const { cfg, faltando } = carregarConfig();
if (faltando.length) {
  console.error("Faltam variáveis de ambiente: " + faltando.join(", ") + ". Veja o .env.example.");
  process.exit(1);
}
const pool = criarPool(cfg.databaseUrl);
const aplicadas = await migrar(pool);
if (aplicadas.length) console.log("Migrações aplicadas:", aplicadas.join(", "));

const workos = new WorkOS(cfg.workosApiKey, { clientId: cfg.workosClientId });
const um = workos.userManagement;
const app = criarApp({
  pool, cfg,
  agenda: criarAgenda({ base: cfg.agendaUrl }),
  workos: {
    createMagicAuth: o => um.createMagicAuth(o),
    authenticateWithMagicAuth: o => um.authenticateWithMagicAuth(o),
  },
});
const srv = app.listen(cfg.porta, () => console.log(`CSNB Associados no ar na porta ${cfg.porta}`));
const parar = () => srv.close(() => pool.end().then(() => process.exit(0)));
process.on("SIGTERM", parar);
process.on("SIGINT", parar);
