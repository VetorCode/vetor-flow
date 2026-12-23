import { iniciarAvisos } from "./avisos.mjs";
import pedidos from "./pedidos.cjs";

const campos = `m.id,m.criado_em,m.externa_id,m.citada_id,m.participante_id,m.tipo,m.enviada_em,
  m.texto,m.transcricao,m.estado,m.proxima_em,
  case when m.da_instancia then 'operacao_vetor' else p.papel end papel`;
const origem =
  "pulse_mensagens m join pulse_participantes p on p.id=m.participante_id";
const inativo = { pronta: false };

// Uma pausa de 60 minutos separa conversas. A citação direta atravessa a pausa.
export async function contexto(db, alvo) {
  const { rows } = await db.query(
    `
    (select ${campos} from ${origem} where m.grupo_id=$1 and m.alteracao is null
      and (m.enviada_em,m.criado_em,m.id)<=(select enviada_em,criado_em,id from pulse_mensagens where id=$2) order by m.enviada_em desc,m.criado_em desc,m.id desc limit 81)
    union all
    (select ${campos} from ${origem} where m.grupo_id=$1 and m.alteracao is null
      and (m.enviada_em,m.criado_em,m.id)>(select enviada_em,criado_em,id from pulse_mensagens where id=$2) order by m.enviada_em,m.criado_em,m.id limit 81)
    order by enviada_em,criado_em,id`,
    [alvo.grupo_id, alvo.id],
  );
  const centro = rows.findIndex((m) => m.id === alvo.id);
  if (centro < 0) throw Error("Origem indisponível");
  let inicio = centro,
    fim = centro;
  while (
    inicio &&
    rows[inicio].enviada_em - rows[inicio - 1].enviada_em <= 3600000
  )
    inicio--;
  while (
    fim + 1 < rows.length &&
    rows[fim + 1].enviada_em - rows[fim].enviada_em <= 3600000
  )
    fim++;
  const bloco = rows.slice(inicio, fim + 1);
  const fontes = bloco.filter(
    (m) =>
      pedidos.externo(m.papel) &&
      (m.id === alvo.id ||
        (m.estado === "fila" && m.proxima_em <= new Date())) &&
      (m.texto.trim() || m.transcricao) &&
      (!["audio", "video"].includes(m.tipo) ||
        m.transcricao ||
        m.id === alvo.id),
  );
  const ids = fontes.slice(0, 12).map((m) => m.id);
  if (!ids.includes(alvo.id)) ids.push(alvo.id);
  const citadas = bloco
    .filter(
      (m) =>
        ids.includes(m.id) &&
        m.citada_id &&
        !bloco.some((c) => c.externa_id === m.citada_id),
    )
    .map((m) => m.citada_id);
  const anteriores = citadas.length
    ? (
        await db.query(
          `
    select ${campos} from ${origem} where m.grupo_id=$1 and m.alteracao is null
    and m.externa_id=any($2::text[]) order by m.enviada_em,m.criado_em,m.id limit 13`,
          [alvo.grupo_id, citadas],
        )
      ).rows
    : [];
  const mensagens = [...anteriores, ...bloco].sort(
    (a, b) => a.enviada_em - b.enviada_em,
  );
  const existentes = (
    await db.query(
      `
    select resumo,estado,evidencia from (
    select e.resumo,e.estado,e.evidencia,e.criado_em,e.id from pulse_eventos e
    join pulse_mensagens m on m.id=e.mensagem_id
    where m.grupo_id=$1 and e.tipo='pedido' and m.alteracao is null
      and (e.estado in ('pendente','confirmado') or m.id=any($2::uuid[]))
    union all
    select a.resumo,'encaminhado',a.evidencia,a.criado_em,a.id from pulse_encaminhamentos a
    join pulse_mensagens m on m.id=a.mensagem_id
    where m.grupo_id=$1 and m.alteracao is null
    ) anteriores order by criado_em desc,id limit 40`,
      [alvo.grupo_id, mensagens.map((m) => m.id)],
    )
  ).rows;
  const incompleto =
    centro - inicio >= 80 ||
    fim - centro >= 80 ||
    citadas.some((id) => !anteriores.some((m) => m.externa_id === id));
  const dados = pedidos.preparar(mensagens, ids, existentes, incompleto);
  if (Buffer.byteLength(JSON.stringify(dados)) > 240000)
    throw Error("Bloco excede o limite de análise");
  return { mensagens, dados, ids };
}

export function registrar({
  post,
  db,
  transaction,
  sign,
  equal,
  assert,
  id,
  model,
  validate,
  one,
}) {
  // O agendamento já existente no n8n retoma a fila a cada cinco minutos.
  post("backlog", async () => ({
    fila: (
      await db.query(`select id,tipo from (
      select distinct on(grupo_id) id,tipo,proxima_em from pulse_mensagens
      where estado in ('fila','processando') and proxima_em<=now() and alteracao is null
      order by grupo_id,proxima_em,enviada_em,id
    ) grupos order by proxima_em limit 12`)
    ).rows,
  }));

  post("context", async (body) =>
    transaction(async (t) => {
      if (!body.id) return inativo;
      const m = await one(
        t,
        `select m.*,case when m.da_instancia then 'operacao_vetor' else p.papel end papel
      from ${origem} where m.id=$1 and m.estado in ('fila','processando')
      and m.proxima_em<=now() and m.alteracao is null for update of m skip locked`,
        [id(body.id)],
      );
      if (!m) return inativo;
      await t.query(
        "update pulse_agent_runs set fim=now(),resultado='interrompido' where mensagem_id=$1 and fim is null",
        [m.id],
      );
      if (!pedidos.externo(m.papel)) {
        await t.query(
          "update pulse_mensagens set estado='concluida' where id=$1",
          [m.id],
        );
        return inativo;
      }
      if (m.tentativas >= 3) {
        await t.query("update pulse_mensagens set estado='erro' where id=$1", [
          m.id,
        ]);
        return inativo;
      }
      // Serializa a reserva por grupo. A transação termina antes da chamada ao modelo.
      if (
        !(await one(
          t,
          "select id from pulse_grupos where id=$1 for update skip locked",
          [m.grupo_id],
        ))
      )
        return inativo;
      const ocupado = await one(
        t,
        `select 1 from pulse_mensagens where grupo_id=$1 and alteracao is null
      and ((estado='processando' and proxima_em>now()) or
        (criado_em>now()-interval '90 seconds' and $2::timestamptz>now()-interval '6 minutes') or
        (tipo in ('audio','video') and transcricao is null and estado='fila' and id<>$3
          and criado_em>now()-interval '3 minutes')) limit 1`,
        [m.grupo_id, m.criado_em, m.id],
      );
      if (ocupado) return inativo;
      await t.query(
        `update pulse_mensagens set estado='processando',tentativas=tentativas+1,
      proxima_em=now()+interval '4 minutes' where id=$1`,
        [m.id],
      );
      const run = await one(
        t,
        `insert into pulse_agent_runs(agencia_id,cliente_id,mensagem_id,modelo)
      values($1,$2,$3,'codex-pedidos-v1') returning id`,
        [m.agencia_id, m.cliente_id, m.id],
      );
      return {
        pronta: true,
        run: run.id,
        assinatura: sign(["context", run.id]),
      };
    }),
  );

  const buscar = (t, run, travar = false) =>
    one(
      t,
      `select m.* from pulse_agent_runs r
    join pulse_mensagens m on m.id=r.mensagem_id where r.id=$1 and r.fim is null
    and r.modelo='codex-pedidos-v1' and m.estado='processando' and m.alteracao is null
    ${travar ? "for update of m" : ""}`,
      [run],
    );
  const digest = (bloco) => sign([bloco.ids, bloco.dados]);
  const assinatura = (run, eventos, versao) =>
    sign(["finish", run, eventos, versao]);

  post("codex", async ({ run, assinatura: token }) => {
    assert(equal(token, sign(["context", id(run)])));
    const m = await buscar(db, run);
    if (!m) return { cancelada: true };
    try {
      const bloco = await contexto(db, m);
      const eventos = pedidos.selecionar(
        await model.codex(pedidos.instrucao, bloco.dados),
        bloco.dados,
      );
      const fonte = eventos.map((e) => e.evidencia).join("\n");
      validate(JSON.stringify({ eventos }), fonte);
      const versao = digest(bloco);
      return {
        run,
        eventos,
        fonte,
        assinatura: versao + "." + assinatura(run, eventos, versao),
      };
    } catch (erro) {
      await transaction(async (t) => {
        if (!(await buscar(t, run, true))) return;
        await t.query(
          "update pulse_agent_runs set resultado='erro',fim=now() where id=$1",
          [run],
        );
        await t.query(
          `update pulse_mensagens set estado=case when tentativas>=3 then 'erro' else 'fila' end,
          proxima_em=now()+interval '1 minute' where id=$1`,
          [m.id],
        );
      });
      throw erro;
    }
  });

  const avisar = iniciarAvisos(db);
  post("finish", async ({ run, eventos, assinatura: token }) => {
    const resultado = await transaction(async (t) => {
      assert(
        typeof token === "string" && /^[a-f0-9]{64}\.[a-f0-9]{64}$/.test(token),
      );
      const [versao, prova] = token.split(".");
      assert(equal(prova, assinatura(id(run), eventos, versao)));
      const m = await buscar(t, run, true);
      if (!m) return { gravados: 0 };
      await t.query("select id from pulse_grupos where id=$1 for update", [
        m.grupo_id,
      ]);
      const bloco = await contexto(t, m);
      // Se a equipe respondeu durante a inferência, o bloco mudou. Reavaliar antes de publicar.
      if (!equal(versao, digest(bloco))) {
        await t.query(
          "update pulse_agent_runs set fim=now(),resultado='contexto_alterado' where id=$1",
          [run],
        );
        await t.query(
          `update pulse_mensagens set estado='fila',proxima_em=now()+interval '90 seconds',
        tentativas=tentativas-1 where id=$1`,
          [m.id],
        );
        return { gravados: 0, reavaliar: true };
      }
      let gravados = 0;
      for (const e of eventos) {
        const fonte = bloco.mensagens[e.linha - 1];
        assert(
          e.tipo === "pedido" &&
            bloco.ids.includes(fonte.id) &&
            pedidos.externo(fonte.papel),
        );
        validate(
          JSON.stringify({ eventos: [e] }),
          [fonte.texto, fonte.transcricao].filter(Boolean).join("\n"),
        );
        if (e.modo === "explicito") {
          const registro = await one(
            t,
            "select pulse_encaminhar($1,$2,$3,$4,$5,$6,$7) as novo",
            [
              run,
              fonte.id,
              e.resumo,
              e.evidencia,
              e.confianca,
              e.prazo,
              e.urgente === true,
            ],
          );
          if (registro.novo) gravados++;
          continue;
        }
        assert(e.modo === "inferido");
        const r = await t.query(
          `insert into pulse_eventos
        (agencia_id,cliente_id,mensagem_id,tipo,resumo,evidencia,confianca,prazo)
        values($1,$2,$3,'pedido',$4,$5,$6,$7) on conflict do nothing`,
          [
            m.agencia_id,
            m.cliente_id,
            fonte.id,
            e.resumo,
            e.evidencia,
            e.confianca,
            e.prazo,
          ],
        );
        gravados += r.rowCount;
      }
      await t.query(
        "update pulse_agent_runs set fim=now(),resultado='ok' where id=$1",
        [run],
      );
      const r = await t.query(
        `update pulse_mensagens set estado='concluida' where id=any($1::uuid[])
      and grupo_id=$2 and alteracao is null and (estado='fila' or id=$3)`,
        [bloco.ids, m.grupo_id, m.id],
      );
      if (r.rowCount !== bloco.ids.length) throw Error("Bloco alterado");
      return { gravados };
    });
    if (resultado.gravados && eventos.some((e) => e.modo === "explicito"))
      void avisar();
    return resultado;
  });
}
