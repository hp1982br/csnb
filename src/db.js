import pg from "pg";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const pasta = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "migrations");

export function criarPool(url) {
  return new pg.Pool({ connectionString: url, max: 10 });
}

export async function transacao(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Aplica as migrações versionadas que ainda não rodaram, em ordem, cada uma numa transação. */
export async function migrar(pool) {
  await pool.query("create table if not exists schema_migrations (nome text primary key, aplicada_em timestamptz not null default now())");
  const feitas = new Set((await pool.query("select nome from schema_migrations")).rows.map(r => r.nome));
  const arquivos = (await readdir(pasta)).filter(f => f.endsWith(".sql")).sort();
  const aplicadas = [];
  for (const f of arquivos) {
    if (feitas.has(f)) continue;
    const sql = await readFile(path.join(pasta, f), "utf8");
    await transacao(pool, async c => {
      await c.query(sql);
      await c.query("insert into schema_migrations (nome) values ($1)", [f]);
    });
    aplicadas.push(f);
  }
  return aplicadas;
}
