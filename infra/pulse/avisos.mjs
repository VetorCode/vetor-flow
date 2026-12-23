// Não deixe nomes e texto externos criarem links, quebras ou marcação no aviso.
function linha(valor, limite) {
  const texto = String(valor ?? "")
    .replace(/(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.[a-z]{2,}\b\S*/gi, "")
    .replace(/[*_`~\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const letras = Array.from(texto);
  return letras.length <= limite
    ? texto
    : letras
        .slice(0, limite - 1)
        .join("")
        .trimEnd() + "…";
}

export function formatar({
  pedido,
  numero,
  cliente,
  solicitante,
  resumo,
  prazo,
  urgente,
}) {
  const autor = linha(solicitante, 60);
  const data =
    prazo &&
    [prazo.getDate(), prazo.getMonth() + 1, prazo.getFullYear()]
      .map((n) => String(n).padStart(2, "0"))
      .join("/");
  return [
    urgente === true ? "🔴 *Pedido urgente*" : "📥 *Novo pedido recebido*",
    "",
    `*${linha(cliente, 80) || "Cliente"}*`,
    linha(resumo, 160) || "Confira a solicitação no Flow.",
    "",
    `👤 Solicitante: ${autor && !/^(sem nome|[+\d ().-]+)$/i.test(autor) ? autor : "Não identificado"}`,
    ...(data ? [`📅 Prazo solicitado: ${data}`] : []),
    `📋 Pedido: #${String(numero).padStart(3, "0")}`,
    "",
    "*Acessar pedido ↓*",
    `https://flow.vetordigital.com.br/r/${numero}-${pedido.slice(0, 8)}`,
    "",
    "_Vetor Pulse_",
  ].join("\n");
}

export async function enviar(item, env, transporte = fetch) {
  const number = env.PULSE_WHATSAPP_DESTINO;
  if (!/^55\d{11}$/.test(number) || !env.PULSE_EVO_KEY || !env.PULSE_EVO_URL)
    throw Error("Configuração de avisos incompleta");
  const text = formatar(item);
  try {
    const resposta = await transporte(
      env.PULSE_EVO_URL.replace(/\/$/, "") + "/message/sendText/whatchdog",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
        headers: {
          "Content-Type": "application/json",
          apikey: env.PULSE_EVO_KEY,
        },
        body: JSON.stringify({ number, text, linkPreview: false }),
      },
    );
    if (resposta.status === 429) return "pendente";
    if ([400, 401, 403, 404, 422].includes(resposta.status)) return "erro";
    if (!resposta.ok) return "incerto";
    const dados = await resposta.json();
    return dados.key?.id && dados.status !== "ERROR" ? "enviado" : "incerto";
  } catch (erro) {
    return ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(erro.cause?.code)
      ? "pendente"
      : "incerto";
  }
}

// Cada reserva é confirmada antes do POST. A fila também sobrevive a reinícios.
export function iniciarAvisos(db, env = process.env) {
  if (
    !/^55\d{11}$/.test(env.PULSE_WHATSAPP_DESTINO) ||
    !env.PULSE_EVO_KEY ||
    !env.PULSE_EVO_URL
  )
    throw Error("Configuração de avisos incompleta");
  let ocupado = false;
  const executar = async () => {
    if (ocupado) return;
    ocupado = true;
    try {
      for (let i = 0; i < 12; i++) {
        const {
          rows: [item],
        } = await db.query("select * from pulse_reservar_aviso_formatado()");
        if (!item) break;
        const estado = await enviar(item, env);
        await db.query("select pulse_finalizar_aviso($1,$2)", [
          item.aviso,
          estado,
        ]);
        if (estado !== "enviado")
          console.error("Pulse aviso", item.aviso, estado);
      }
    } catch (erro) {
      console.error(
        "Pulse falha na fila de avisos",
        erro.code ?? "indeterminado",
      );
    } finally {
      ocupado = false;
    }
  };
  setInterval(executar, 30000).unref();
  return executar;
}
