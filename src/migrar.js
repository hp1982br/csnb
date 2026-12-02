import { carregarConfig } from "./config.js";
import { criarPool, migrar } from "./db.js";

const { cfg } = carregarConfig();
if (!cfg.databaseUrl) { console.error("Defina DATABASE_URL."); process.exit(1); }
const pool = criarPool(cfg.databaseUrl);
const a = await migrar(pool);
console.log(a.length ? "Migrações aplicadas: " + a.join(", ") : "Banco já está atualizado.");
await pool.end();
