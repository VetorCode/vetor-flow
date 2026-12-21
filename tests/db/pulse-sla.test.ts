import { afterAll, beforeAll, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const b = bancoDeTeste();
let c: Cenario;
beforeAll(async () => {
  await b.iniciar();
  c = await criarCenario(b.db);
  await b.db.query(
    "insert into app.pulse_origens(agencia_id,instancia) values($1,'c6e65ad7-8f2d-44be-9c44-8017087f5aa9')",
    [c.agA],
  );
});
afterAll(() => b.encerrar());

it("abre sem IA, mantém a primeira mensagem e reconcilia resposta e papel", async () => {
  const a = c.agA,
    cliente = c.clientes.agroSul;
  const grupo = (
    await b.db.query(
      "insert into pulse_grupos(agencia_id,cliente_id,nome,jid,inicio) values($1,$2,'SLA','99918888@g.us',now()-interval '4 hours') returning id",
      [a, cliente],
    )
  ).rows[0].id;
  await b.db.query(
    `insert into pulse_participantes(agencia_id,cliente_id,remetente,nome,papel)
    select $1,$2,p,p,p from unnest(array['cliente','stakeholder','cs_vetor','operacao_vetor','desconhecido']) p`,
    [a, cliente],
  );
  const enviar = (min: number, autor: string, tipo = "text") =>
    b.db.query(
      `insert into pulse_mensagens
    (agencia_id,cliente_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto)
    select agencia_id,cliente_id,$3,id,$4,now()-make_interval(mins=>$5),$6,'Oi'
    from pulse_participantes where agencia_id=$1 and cliente_id=$2 and remetente=$7 on conflict do nothing`,
      [a, cliente, grupo, String(min), min, tipo, autor],
    );
  const sql =
    "select quantidade,fora_sla,provisoria,resposta,extract(epoch from now()-inicio)::int idade from pulse_ciclos_sla order by inicio";
  const ciclos = () => b.como(c.pessoas.donoA, a, (q) => q(sql));
  await enviar(80, "cliente");
  await enviar(75, "stakeholder");
  await enviar(72, "cs_vetor", "reactionMessage");
  expect((await enviar(80, "cliente")).rowCount).toBe(0);
  expect(await ciclos()).toEqual([
    {
      quantidade: "2",
      fora_sla: true,
      provisoria: false,
      resposta: null,
      idade: 4800,
    },
  ]);
  await enviar(10, "operacao_vetor");
  await enviar(60, "cs_vetor");
  await enviar(20, "cliente");
  await enviar(5, "desconhecido");
  const r = await ciclos();
  expect(r.map((x) => x.fora_sla)).toEqual([false, false, false]);
  expect(r[2].provisoria).toBe(true);
  await b.db.query(
    "update pulse_participantes set papel='cs_vetor' where agencia_id=$1 and remetente='desconhecido'",
    [a],
  );
  expect(await ciclos()).toHaveLength(2);
  expect(await b.contar(c.pessoas.donoB, c.agB, sql)).toBe(0);
  expect(await b.contar(c.pessoas.clienteA, a, sql)).toBe(0);
  await b.isolado(async () => {
    await b.db.query("grant vetor_pulse_worker to current_user");
    await b.db.query("set local role vetor_pulse_worker");
    expect(
      (
        await b.db.query(
          "select primeira_resposta_min from pulse_indicadores where id=$1",
          [grupo],
        )
      ).rows[0].primeira_resposta_min,
    ).toBe("15");
  });
});
