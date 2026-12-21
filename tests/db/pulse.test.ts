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

it("restringe o Pulse à equipe autorizada e preserva a origem e a auditoria", async () => {
  const { agA, agB, clientes, pessoas } = c;
  const revisar = (acao: string, dados: object) =>
    b.persistente(pessoas.donoA, agA, "select public.pulse_revisar($1,$2)", [
      acao,
      dados,
    ]);
  const grupo = {
    cliente_id: clientes.agroSul,
    nome: "Grupo QA",
    sla_minutos: 60,
    jid: "123456789@g.us",
  };
  await expect(
    revisar("vincular", { ...grupo, cliente_id: clientes.clienteB }),
  ).rejects.toThrow();
  await revisar("vincular", grupo);
  for (const [pessoa, agencia] of [
    [pessoas.clienteA, agA],
    [pessoas.donoB, agB],
    [pessoas.designerA, agA],
  ] as const) {
    expect(await b.contar(pessoa, agencia, "select * from pulse_grupos")).toBe(
      0,
    );
  }
  await expect(
    b.persistente(
      pessoas.clienteA,
      agA,
      "select pulse_revisar('vincular',$1)",
      [grupo],
    ),
  ).rejects.toThrow();
  const origem = [agA, clientes.agroSul];
  await b.db.query(
    `insert into pulse_participantes(agencia_id,cliente_id,remetente,nome,papel)
    values($1,$2,'a','Exemplo','cliente'),($1,$2,'b','Equipe','cs_vetor')`,
    origem,
  );
  const sql = `insert into pulse_mensagens(agencia_id,cliente_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto)
    select p.agencia_id,p.cliente_id,g.id,p.id,p.remetente,
    now()-case p.remetente when 'a' then interval '2 hours' else interval '50 minutes' end,
    'conversation','Preciso da arte' from pulse_participantes p join pulse_grupos g using(agencia_id,cliente_id)
    on conflict do nothing`;
  expect((await b.db.query(sql)).rowCount).toBe(2);
  expect((await b.db.query(sql)).rowCount).toBe(0);
  const {
    rows: [evento],
  } = await b.db
    .query(`insert into pulse_eventos(agencia_id,cliente_id,mensagem_id,tipo,resumo,evidencia,confianca)
    select agencia_id,cliente_id,id,'pedido','Arte','Preciso da arte',0.95 from pulse_mensagens where externa_id='a' returning *`);
  await revisar("confirmar", evento);
  await expect(revisar("descartar", evento)).rejects.toThrow();
  const [metricas] = await b.como(pessoas.donoA, agA, (q) =>
    q("select * from pulse_indicadores"),
  );
  expect(Number(metricas.abertos)).toBe(1);
  expect(Number(metricas.primeira_resposta_min)).toBe(70);
  expect(Number(metricas.fora_sla)).toBe(1);
  await revisar("resolver", { ...evento, versao: 2 });
  expect(
    await b.contar(
      pessoas.donoA,
      agA,
      "select * from pulse_historicos where entidade='pulse_eventos'",
    ),
  ).toBe(3);
});

it("o worker só cria eventos pendentes com evidência literal em grupos ativos", async () => {
  const { agA, clientes } = c;
  await b.isolado(async () => {
    const {
      rows: [grupo],
    } = await b.db.query(
      `insert into pulse_grupos(agencia_id,cliente_id,nome,jid,inicio)
      values($1,$2,'Grupo B','987654321@g.us',now()-interval '1 hour') returning id`,
      [agA, clientes.aurora],
    );
    const {
      rows: [pessoa],
    } = await b.db.query(
      `insert into pulse_participantes(agencia_id,cliente_id,remetente,nome)
      values($1,$2,'autor','Teste') returning id`,
      [agA, clientes.aurora],
    );
    const {
      rows: [mensagem],
    } = await b.db.query(
      `insert into pulse_mensagens(agencia_id,cliente_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto)
      values($1,$2,$3,$4,'id',now(),'conversation','Aprovado') returning id`,
      [agA, clientes.aurora, grupo.id, pessoa.id],
    );
    const inserir = (trecho: string, estado: string) =>
      b.isolado(async () => {
        // no Supabase local o dono das migrações é "postgres", que cria o papel mas não pode assumi-lo
        await b.db.query("grant vetor_pulse_worker to current_user");
        await b.db.query("set local role vetor_pulse_worker");
        await b.db.query(
          `insert into pulse_eventos(agencia_id,cliente_id,mensagem_id,tipo,resumo,evidencia,confianca,estado)
        values($1,$2,$3,'aprovacao','Arte',$4,0.8,$5)`,
          [agA, clientes.aurora, mensagem.id, trecho, estado],
        );
      });
    await inserir("Aprovado", "pendente");
    await expect(inserir("Inventado", "pendente")).rejects.toThrow();
    await expect(inserir("Aprovado", "confirmado")).rejects.toThrow();
    await b.db.query("update pulse_grupos set ativo=false where id=$1", [
      grupo.id,
    ]);
    await expect(inserir("Aprovado", "pendente")).rejects.toThrow();
  });
});

it("descobre uma vez, mede sem cliente e respeita pausa e isolamento", async () => {
  const { agA, agB, pessoas } = c;
  const sql = "select pulse_descobrir('777777@g.us','Grupo automático') ativo";
  await expect(b.como(pessoas.donoA, agA, (q) => q(sql))).rejects.toThrow();
  await b.isolado(async () => {
    await b.db.query("grant vetor_pulse_worker to current_user");
    await b.db.query("set local role vetor_pulse_worker");
    for (let i = 0; i < 2; i++) {
      expect((await b.db.query(sql)).rows[0].ativo).toBe(true);
    }
    const grupos = await b.db.query("select * from pulse_grupos where jid='777777@g.us'");
    expect(grupos.rows).toHaveLength(1);
    const [grupo] = grupos.rows;
    expect(grupo).toMatchObject({ agencia_id: agA, cliente_id: null, sla_minutos: 60 });
    await b.db.query(
      `insert into pulse_participantes(agencia_id,remetente,nome,papel)
       values ($1,'externo','Visitante','cliente'),($1,'interno','Atendimento','cs_vetor')`,
      [agA],
    );
    const gravar = () => b.db.query(
      `insert into pulse_mensagens(agencia_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto)
       select agencia_id,$1,id,remetente,now()-case papel when 'cliente' then interval '17 min'
       else interval '2 min' end,'text','Mensagem' from pulse_participantes
       where cliente_id is null on conflict(grupo_id,externa_id) do nothing`,
      [grupo.id],
    );
    expect((await gravar()).rowCount).toBe(2);
    expect((await gravar()).rowCount).toBe(0);
    await b.db.query("reset role");
    const consulta = "select primeira_resposta_min,fora_sla from pulse_indicadores where id=$1";
    expect(await b.como(pessoas.donoA, agA, (q) => q(consulta, [grupo.id])))
      .toEqual([{ primeira_resposta_min: "15", fora_sla: "0" }]);
    expect(await b.contar(pessoas.donoB, agB, consulta, [grupo.id])).toBe(0);
    await expect(b.isolado(() => b.db.query(
      `insert into pulse_mensagens(agencia_id,grupo_id,participante_id,externa_id,enviada_em,tipo,texto)
       select $1,$2,id,'invalida',now(),'text','Teste' from pulse_participantes where remetente='externo'`,
      [agB, grupo.id],
    ))).rejects.toMatchObject({ code: "23503" });
    await b.db.query("update pulse_grupos set ativo=false where id=$1", [grupo.id]);
    await b.db.query("set local role vetor_pulse_worker");
    expect((await b.db.query(sql)).rows[0].ativo).toBe(false);
  });
});
