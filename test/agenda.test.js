import { test } from "node:test";
import assert from "node:assert/strict";
import { criarAgenda, enxugar } from "../src/agenda.js";

const BASE = "https://agenda.exemplo";
const ev = (id, extra = {}) => ({ id, nome: "Evento " + id, data_inicio: "2026-12-05", hora_inicio: "19:00", local: "Sede", cidade: "Brasília", uf: "DF", fontes: [{ url: "https://fonte.exemplo/x" }], ...extra });

test("enxuga o evento e descarta links que não são https", () => {
  const e = enxugar(ev("a1", { inscricao_url: "javascript:alert(1)", descricao: "longa", cpf: "123" }), BASE);
  assert.equal(e.inscricao, "");
  assert.equal(e.fonte, "https://fonte.exemplo/x");
  assert.equal(e.link, BASE + "/?evento=a1");
  assert.equal(e.cpf, undefined);
  assert.equal(enxugar({ id: "../x" }, BASE), null);
});

test("pagina até o limite, respeita os parâmetros da API e guarda em cache", async () => {
  const pedidos = [];
  const fetch = async url => {
    pedidos.push(new URL(url));
    const p = Number(new URL(url).searchParams.get("pagina"));
    return { ok: true, json: async () => ({ total_eventos: 30, eventos: Array.from({ length: 12 }, (_, i) => ev("p" + p + "-" + i)), tem_mais: true }) };
  };
  const obter = criarAgenda({ base: BASE, fetch, agora: () => new Date("2026-12-02T12:00:00Z") });
  const d = await obter("df");
  assert.equal(pedidos.length, 3);
  assert.equal(d.eventos.length, 36);
  const q = pedidos[0].searchParams;
  assert.equal(q.get("uf"), "DF"); assert.equal(q.get("limite"), "12");
  assert.equal(q.get("inicio"), "2026-12-02"); assert.equal(q.get("fim"), "2027-01-01");
  await obter("df");
  assert.equal(pedidos.length, 3, "segunda leitura vem do cache");
  await obter("clubes");
  assert.equal(pedidos.at(-1).searchParams.get("clubes"), "1");
});

test("se a Agenda Preta cair, serve a última versão marcada como desatualizada", async () => {
  let t = Date.parse("2026-12-02T12:00:00Z"), cair = false;
  const fetch = async () => { if (cair) throw new Error("rede"); return { ok: true, json: async () => ({ total_eventos: 1, eventos: [ev("z")], tem_mais: false }) }; };
  const obter = criarAgenda({ base: BASE, fetch, ttlMs: 1000, agora: () => new Date(t) });
  await obter("df");
  cair = true; t += 5000;
  const d = await obter("df");
  assert.equal(d.desatualizado, true);
  assert.equal(d.eventos[0].id, "z");
  const nova = criarAgenda({ base: BASE, fetch });
  await assert.rejects(nova("df"));
});
