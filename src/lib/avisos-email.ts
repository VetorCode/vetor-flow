import "server-only";
import { createClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { enderecoDoAviso, montarEmail } from "@/lib/avisos-email-corpo";

/**
 * Avisos por e-mail. Os avisos nascem no banco (gatilhos); aqui o servidor manda o e-mail de
 * cada um, uma vez só, e marca `email_enviado_em`.
 *
 * Precisa de três variáveis de ambiente (na Vercel, nunca no código):
 *   RESEND_API_KEY, SUPABASE_SERVICE_ROLE_KEY e NEXT_PUBLIC_SUPABASE_URL.
 * Sem elas, nada é enviado e nada quebra: os avisos continuam dentro do sistema.
 * A chave "service role" só é usada aqui, para ler avisos de outras pessoas e marcá-los enviados.
 * Remetente: AVISOS_REMETENTE (padrão "Vetor Flow <avisos@vetordigital.com.br>").
 */

const REMETENTE_PADRAO = "Vetor Flow <avisos@vetordigital.com.br>";
const SITE_PADRAO = "https://flow.vetordigital.com.br";
const LOTE = 25;
const JANELA_MS = 24 * 60 * 60 * 1000;

type Aviso = {
  id: string;
  pessoa_id: string;
  tipo: string;
  titulo: string;
  texto: string | null;
  pedido_id: string | null;
  peca_id: string | null;
  tarefa_id: string | null;
  cliente_id: string | null;
};

function clienteDeServico() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) return null;
  return createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Manda os e-mails dos avisos pendentes. Seguro de rodar várias vezes ao mesmo tempo. */
export async function enviarAvisosPendentes(): Promise<{ enviados: number }> {
  const resend = process.env.RESEND_API_KEY;
  const banco = clienteDeServico();
  if (!resend || !banco) {
    console.warn(
      "[avisos-email] sem RESEND_API_KEY ou SUPABASE_SERVICE_ROLE_KEY neste ambiente: nada enviado.",
    );
    return { enviados: 0 };
  }
  const site = process.env.NEXT_PUBLIC_SITE_URL || SITE_PADRAO;
  const remetente = process.env.AVISOS_REMETENTE || REMETENTE_PADRAO;

  const { data: candidatos, error: erroLeitura } = await banco
    .from("notificacoes")
    .select("id")
    .is("email_enviado_em", null)
    .is("excluido_em", null)
    .is("lida_em", null)
    .gt("criado_em", new Date(Date.now() - JANELA_MS).toISOString())
    .order("criado_em")
    .limit(LOTE);
  if (erroLeitura) {
    // só o motivo, nunca as chaves
    console.error(
      "[avisos-email] não consegui ler os avisos:",
      erroLeitura.message,
    );
    return { enviados: 0 };
  }
  if (!candidatos?.length) return { enviados: 0 };

  // reserva os avisos antes de enviar: duas execuções ao mesmo tempo não mandam o mesmo e-mail duas vezes
  const { data: avisos, error: erroReserva } = await banco
    .from("notificacoes")
    .update({ email_enviado_em: new Date().toISOString() })
    .in(
      "id",
      candidatos.map((c) => c.id),
    )
    .is("email_enviado_em", null)
    .select(
      "id, pessoa_id, tipo, titulo, texto, pedido_id, peca_id, tarefa_id, cliente_id",
    );
  if (erroReserva) {
    console.error(
      "[avisos-email] não consegui reservar os avisos:",
      erroReserva.message,
    );
    return { enviados: 0 };
  }
  if (!avisos?.length) return { enviados: 0 };

  const pessoaIds = [...new Set(avisos.map((a) => a.pessoa_id as string))];
  const [{ data: pessoas }, { data: acessos }, { data: dados }] =
    await Promise.all([
      banco.from("pessoas").select("id, nome, email").in("id", pessoaIds),
      banco
        .from("acessos_cliente")
        .select("pessoa_id")
        .in("pessoa_id", pessoaIds)
        .is("excluido_em", null),
      banco
        .from("pessoas_dados")
        .select("pessoa_id, avisos_por_email")
        .in("pessoa_id", pessoaIds),
    ]);

  const clientes = new Set((acessos ?? []).map((x) => x.pessoa_id as string));
  let enviados = 0;
  const devolver: string[] = [];
  for (const a of avisos as Aviso[]) {
    const pessoa = pessoas?.find((p) => p.id === a.pessoa_id);
    const aceita =
      dados?.find((d) => d.pessoa_id === a.pessoa_id)?.avisos_por_email !==
      false;
    if (!pessoa?.email || !aceita) continue; // fica marcado: a pessoa não quer (ou não tem) e-mail
    const { html, text } = montarEmail(
      a,
      enderecoDoAviso(site, a, clientes.has(a.pessoa_id)),
      (pessoa.nome as string) ?? "",
    );
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resend}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: remetente,
          to: [pessoa.email],
          subject: a.titulo,
          html,
          text,
        }),
      });
      if (r.ok) enviados++;
      else {
        const corpo = (await r.text().catch(() => "")).slice(0, 300);
        console.error(
          `[avisos-email] o Resend recusou (${r.status}): ${corpo}`,
        );
        devolver.push(a.id);
      }
    } catch (e) {
      console.error(
        "[avisos-email] falha ao chamar o Resend:",
        e instanceof Error ? e.message : "erro",
      );
      devolver.push(a.id);
    }
  }
  // o que falhou volta para a fila (tenta de novo na próxima ação)
  if (devolver.length)
    await banco
      .from("notificacoes")
      .update({ email_enviado_em: null })
      .in("id", devolver);
  return { enviados };
}

/** Chame depois de uma ação que pode ter criado avisos: o envio roda depois da resposta, sem atrasar a tela. */
export function dispararAvisos() {
  after(async () => {
    try {
      await enviarAvisosPendentes();
    } catch (e) {
      // aviso por e-mail nunca derruba a ação do usuário
      console.error(
        "[avisos-email] erro inesperado:",
        e instanceof Error ? e.message : "erro",
      );
    }
  });
}
