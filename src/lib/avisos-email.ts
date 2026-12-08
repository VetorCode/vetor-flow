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
  if (!resend || !banco) return { enviados: 0 };
  const site = process.env.NEXT_PUBLIC_SITE_URL || SITE_PADRAO;
  const remetente = process.env.AVISOS_REMETENTE || REMETENTE_PADRAO;

  const { data: candidatos } = await banco
    .from("notificacoes")
    .select("id")
    .is("email_enviado_em", null)
    .is("excluido_em", null)
    .is("lida_em", null)
    .gt("criado_em", new Date(Date.now() - JANELA_MS).toISOString())
    .order("criado_em")
    .limit(LOTE);
  if (!candidatos?.length) return { enviados: 0 };

  // reserva os avisos antes de enviar: duas execuções ao mesmo tempo não mandam o mesmo e-mail duas vezes
  const { data: avisos } = await banco
    .from("notificacoes")
    .update({ email_enviado_em: new Date().toISOString() })
    .in(
      "id",
      candidatos.map((c) => c.id),
    )
    .is("email_enviado_em", null)
    .select(
      "id, pessoa_id, tipo, titulo, texto, pedido_id, peca_id, tarefa_id",
    );
  if (!avisos?.length) return { enviados: 0 };

  const pessoaIds = [...new Set(avisos.map((a) => a.pessoa_id as string))];
  const [{ data: pessoas }, { data: dados }] = await Promise.all([
    banco.from("pessoas").select("id, nome, email").in("id", pessoaIds),
    banco
      .from("pessoas_dados")
      .select("pessoa_id, avisos_por_email")
      .in("pessoa_id", pessoaIds),
  ]);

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
      enderecoDoAviso(site, a),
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
      else devolver.push(a.id);
    } catch {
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
    } catch {
      // aviso por e-mail nunca derruba a ação do usuário
    }
  });
}
