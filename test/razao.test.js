import { test } from "node:test";
import assert from "node:assert/strict";
import { motor, retrato } from "../src/razao.js";

const lote = (lines, ini = "2026-06-01", fim = "2026-11-30") => ({ id: "b1", ini, fim, lines });
const pix = (k, mid, amt, pd, st = "ok") => ({ k, st, mid, dest: "contrib", amt, pd, post: pd });

test("adesão R$ 55 e R$ 300 adiantados deixam pago até dez/26", () => {
  const S = { members: [{ id: "m1", n: "Marina Tavares", ad: "2026-06", st: "ativo" }],
    batches: [lote([pix("a", "m1", 5500, "2026-06-05"), pix("b", "m1", 30000, "2026-07-05")])] };
  const E = motor(S, "2026-12-02"), r = retrato(E, S.members[0]);
  assert.equal(r.s, "ok");
  assert.equal(r.pt, "2026-12");
  assert.equal(r.owed, 0);
  assert.equal(r.ob[0].k, "ades");
});

test("sobra de R$ 100 vira crédito e avança o pago até", () => {
  const S = { members: [{ id: "m1", n: "Ana", ad: "2026-10", st: "ativo" }],
    batches: [lote([pix("a", "m1", 5500, "2026-10-05"), pix("b", "m1", 20000, "2026-11-05")])] };
  const r = retrato(motor(S, "2026-12-02"), S.members[0]);
  assert.equal(r.credit, 10000);
  assert.equal(r.s, "cred");
  assert.equal(r.pt, "2027-02");
});

test("competência sem pagamento dentro do extrato conciliado vira pendência confirmada", () => {
  const S = { members: [{ id: "m1", n: "Rafael", ad: "2026-08", st: "ativo" }],
    batches: [lote([pix("a", "m1", 5500, "2026-08-05"), pix("b", "m1", 5000, "2026-09-10")])] };
  const r = retrato(motor(S, "2026-12-02"), S.members[0]);
  assert.equal(r.s, "pend");
  assert.deepEqual(r.conf.map(b => b.c), ["2026-10", "2026-11"]);
  assert.equal(r.owed, 10000);
});

test("com Pix ainda a conferir ninguém é tratado como devedor", () => {
  const S = { members: [{ id: "m1", n: "Rafael", ad: "2026-08", st: "ativo" }],
    batches: [lote([pix("a", "m1", 5500, "2026-08-05"), { k: "c", st: "pend", amt: 5000, pd: "2026-11-10", post: "2026-11-10", payer: "Outra Pessoa" }])] };
  const r = retrato(motor(S, "2026-12-02"), S.members[0]);
  assert.equal(r.s, "conf");
  assert.equal(r.owed, 0);
  assert.ok(r.ob.every(b => b.st !== "aberto"));
});

test("período da conta Avaas fica quitado (provisório) sem extrato importado", () => {
  const S = { members: [{ id: "m1", n: "Joana", ad: "2024-11", st: "ativo" }], batches: [lote([], "2026-06-01", "2026-11-30")] };
  const r = retrato(motor(S, "2026-12-02"), S.members[0]);
  assert.ok(r.ob.filter(b => b.c >= "2024-12" && b.c <= "2025-04").every(b => b.st === "prov"));
});

test("complemento parcial mostra quanto falta", () => {
  const S = { members: [{ id: "m1", n: "Beatriz", ad: "2026-10", st: "ativo" }],
    batches: [lote([pix("a", "m1", 5500, "2026-10-05"), pix("b", "m1", 4000, "2026-11-10")])] };
  const r = retrato(motor(S, "2026-11-25"), S.members[0]);
  assert.deepEqual(r.part, { c: "2026-11", f: 1000 });
});
