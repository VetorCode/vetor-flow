import { afterAll, beforeAll, expect, it } from "vitest";
import { bancoDeTeste } from "./banco-teste";
import { criarCenario, type Cenario } from "./cenario";

const b = bancoDeTeste();
let c: Cenario;
beforeAll(async () => {
  await b.iniciar();
  c = await criarCenario(b.db);
  await b.db.query("grant vetor_pulse_worker to current_user");
  await b.db.query(
    "insert into app.pulse_origens(agencia_id,instancia) values($1,'c6e65ad7-8f2d-44be-9c44-8017087f5aa9')",
    [c.agA],
  );
});
afterAll(() => b.encerrar());

const registrar =
  "select pulse_encaminhar($1,$2,'Revisar arte',$3,0.97,null) as novo";
const reservar = "select * from pulse_reservar_aviso_formatado()";
async function preparar(cliente: string | null, papel = "stakeholder") {
  const args = [c.agA, cliente];
  const {
    rows: [g],
  } = await b.db.query(
    "insert into pulse_grupos(agencia_id,cliente_id,jid,nome,inicio) values($1,$2,'123456@g.us','QA','epoch') returning id",
    args,
  );
  const {
    rows: [p],
  } = await b.db.query(
    "insert into pulse_participantes(agencia_id,cliente_id,remetente,nome,papel) values($1,$2,'a','QA',$3) returning id",
    [...args, papel],
  );
  const {
    rows: [m],
  } = await b.db.query(
    `insert into pulse_mensagens(agencia_id,cliente_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto,estado)
    values($1,$2,$3,$4,'x',now(),'conversation','Por favor revise a arte','processando') returning id`,
    [...args, g.id, p.id],
  );
  const {
    rows: [r],
  } = await b.db.query(
    "insert into pulse_agent_runs(agencia_id,cliente_id,mensagem_id,modelo) values($1,$2,$3,'codex-pedidos-v1') returning id",
    [...args, m.id],
  );
  await b.db.query("set local role vetor_pulse_worker");
  return { grupo: g.id, args: [r.id, m.id, "revise a arte"] };
}

it("abre uma triagem com evidência e reserva o aviso uma única vez", () =>
  b.isolado(async () => {
    const { args } = await preparar(c.clientes.agroSul);
    expect((await b.db.query(registrar, args)).rows[0].novo).toBe(true);
    expect((await b.db.query(registrar, args)).rows[0].novo).toBe(false);
    const {
      rows: [item],
    } = await b.db.query(reservar);
    expect(item.pedido).toBeTruthy();
    expect(item).toMatchObject({
      cliente: "Agro Sul Sementes",
      solicitante: "QA",
      resumo: "Revisar arte",
      prazo: null,
      urgente: false,
    });
    expect((await b.db.query(reservar)).rowCount).toBe(0);
    await b.db.query("select pulse_finalizar_aviso($1,'incerto')", [
      item.aviso,
    ]);
    expect((await b.db.query(reservar)).rowCount).toBe(0);
    await b.db.query("reset role");
    const {
      rows: [pedido],
    } = await b.db.query("select * from pedidos where id=$1", [item.pedido]);
    expect(pedido).toMatchObject({
      agencia_id: c.agA,
      cliente_id: c.clientes.agroSul,
      estado: "triagem",
      contrato_id: null,
      briefing: expect.stringContaining("revise a arte"),
    });
    expect(pedido.prazo_triagem).toBeTruthy();
    expect(
      (
        await b.db.query("select id from pecas where pedido_id=$1", [
          item.pedido,
        ])
      ).rowCount,
    ).toBe(0);
  }));

it("aguarda destino ativo sem alterar o histórico", () =>
  b.isolado(async () => {
    const { grupo, args } = await preparar(null);
    await b.db.query(
      "select pulse_encaminhar($1,$2,'Revisar arte',$3,0.97,'2027-01-02T01:00:00Z',true)",
      args,
    );
    expect((await b.db.query(reservar)).rowCount).toBe(0);
    await b.db.query("reset role");
    await expect(
      b.isolado(() =>
        b.db.query(
          "update pulse_grupos set cliente_pedidos_id=$1 where id=$2",
          [c.clientes.clienteB, grupo],
        ),
      ),
    ).rejects.toThrow();
    await b.db.query(
      "update pulse_grupos set cliente_pedidos_id=$1 where id=$2",
      [c.clientes.agroSul, grupo],
    );
    await b.db.query("set local role vetor_pulse_worker");
    const {
      rows: [item],
    } = await b.db.query(reservar);
    expect(item.pedido).toBeTruthy();
    expect(item.urgente).toBe(true);
    expect(item.prazo).toEqual(new Date(2027, 0, 1));
    await b.db.query("select pulse_finalizar_aviso($1,'enviado')", [
      item.aviso,
    ]);
    expect((await b.db.query(reservar)).rowCount).toBe(0);
  }));

it("bloqueia acesso da interface, autoria da equipe e evidência inventada", async () => {
  await expect(
    b.como(c.pessoas.donoA, c.agA, (q) => q(reservar)),
  ).rejects.toThrow();
  await expect(
    b.como(null, null, (q) => q("select * from pulse_encaminhamentos")),
  ).rejects.toThrow();
  for (const papel of ["operacao_vetor", "cliente"]) {
    await b.isolado(async () => {
      const { args } = await preparar(c.clientes.agroSul, papel);
      if (papel === "cliente") args[2] = "inventado";
      await expect(b.db.query(registrar, args)).rejects.toThrow(
        "Origem de pedido inválida",
      );
    });
  }
});
