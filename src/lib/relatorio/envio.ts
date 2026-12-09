import "server-only";
import { createClient } from "@supabase/supabase-js";
import { rotuloDoMes, type Relatorio } from "./index";
import { emailDoRelatorio, hojeEmSaoPaulo, semContrato } from "./envio-corpo";
import { carregarIdentidade } from "./identidade";
import { gerarPdf, type FormatoPdf } from "./pdf";

/**
 * Envio automático dos relatórios mensais (chamado todo dia pelo cron da Vercel).
 * 1. pede ao banco quais relatórios já deviam ter saído;
 * 2. fecha o mês (foto dos números);
 * 3. avisa no portal quem pode ver resultados;
 * 4. manda o PDF por e-mail (Resend) para esses contatos e para os e-mails extras.
 * Variáveis (só na Vercel): SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SUPABASE_URL, RESEND_API_KEY.
 */

const REMETENTE_PADRAO = "Vetor Flow <avisos@vetordigital.com.br>";
const SITE_PADRAO = "https://flow.vetordigital.com.br";

export async function enviarRelatoriosDevidos(): Promise<{
  gerados: number;
  avisos: number;
  emails: number;
  erros: number;
}> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resend = process.env.RESEND_API_KEY;
  const total = { gerados: 0, avisos: 0, emails: 0, erros: 0 };
  if (!url || !chave) {
    console.warn(
      "[relatorios] sem SUPABASE_SERVICE_ROLE_KEY neste ambiente: nada feito.",
    );
    return total;
  }
  const banco = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const site = (process.env.NEXT_PUBLIC_SITE_URL || SITE_PADRAO).replace(
    /\/$/,
    "",
  );
  const remetente = process.env.AVISOS_REMETENTE || REMETENTE_PADRAO;

  const { data: devidos, error } = await banco.rpc("relatorios_devidos", {
    p_hoje: hojeEmSaoPaulo(),
  });
  if (error) {
    console.error(
      "[relatorios] não consegui listar os devidos:",
      error.message,
    );
    total.erros++;
    return total;
  }

  for (const d of (devidos ?? []) as {
    agendamento_id: string;
    agencia_id: string;
    cliente_id: string;
    competencia: string;
  }[]) {
    try {
      const { data: id, error: eGerar } = await banco.rpc(
        "gerar_relatorio_automatico",
        {
          p_agencia: d.agencia_id,
          p_cliente: d.cliente_id,
          p_competencia: d.competencia,
        },
      );
      if (eGerar) throw new Error(eGerar.message);
      if (!id) continue; // mês sem movimento: nada a mandar
      total.gerados++;

      const [{ data: ag }, { data: gerado }, { data: acessos }] =
        await Promise.all([
          banco
            .from("relatorios_agendados")
            .select("avisar_portal, enviar_email, emails_extras, pdf_formato")
            .eq("id", d.agendamento_id)
            .single(),
          banco
            .from("relatorios_gerados")
            .select("dados")
            .eq("id", id)
            .single(),
          banco
            .from("acessos_cliente")
            .select("pessoa_id, pode_ver_contrato")
            .eq("cliente_id", d.cliente_id)
            .eq("pode_ver_resultados", true)
            .is("excluido_em", null),
        ]);
      if (!ag || !gerado) throw new Error("relatório gerado não encontrado");
      const r = { ...(gerado.dados as Relatorio), fixado: true } as Relatorio;
      const mes = rotuloDoMes(d.competencia);
      const link = `${site}/relatorios?cliente=${d.cliente_id}&mes=${d.competencia}`;
      const pessoaIds = (acessos ?? []).map((a) => a.pessoa_id as string);

      if (ag.avisar_portal && pessoaIds.length) {
        const { error: eNot } = await banco.from("notificacoes").insert(
          pessoaIds.map((pessoa_id) => ({
            agencia_id: d.agencia_id,
            pessoa_id,
            tipo: "relatorio",
            titulo: `Relatório de ${mes} disponível`,
            texto: `Os resultados de ${mes} já estão no sistema. Quer ver?`,
            cliente_id: d.cliente_id,
            // o e-mail com PDF é enviado por este processo; evita o e-mail simples duplicado
            email_enviado_em: new Date().toISOString(),
          })),
        );
        if (eNot) throw new Error(eNot.message);
        total.avisos += pessoaIds.length;
      }

      if (ag.enviar_email && resend) {
        const { data: pessoas } = pessoaIds.length
          ? await banco.from("pessoas").select("id, email").in("id", pessoaIds)
          : { data: [] };
        const comContrato = new Set(
          (acessos ?? [])
            .filter((a) => a.pode_ver_contrato)
            .map((a) => a.pessoa_id as string),
        );
        const destinos = new Map<string, boolean>(); // email -> pode ver o contrato
        for (const p of pessoas ?? [])
          if (p.email)
            destinos.set(
              (p.email as string).toLowerCase(),
              comContrato.has(p.id as string),
            );
        for (const e of (ag.emails_extras as string[]) ?? [])
          if (!destinos.has(e.toLowerCase()))
            destinos.set(e.toLowerCase(), false);

        const formato = ag.pdf_formato as FormatoPdf;
        const identidade = await carregarIdentidade(banco, d.cliente_id);
        const pdfCompleto = (await gerarPdf(r, formato, identidade)).toString(
          "base64",
        );
        const pdfReduzido = (
          await gerarPdf(semContrato(r), formato, identidade)
        ).toString("base64");
        const { titulo, html, text } = emailDoRelatorio(
          r.cliente.nome,
          d.competencia,
          link,
        );
        const arquivo = `relatorio-${d.competencia}.pdf`;

        let enviouAlgum = false;
        for (const [para, vcontrato] of destinos) {
          const resp = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resend}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: remetente,
              to: [para],
              subject: titulo,
              html,
              text,
              attachments: [
                {
                  filename: arquivo,
                  content: vcontrato ? pdfCompleto : pdfReduzido,
                },
              ],
            }),
          });
          if (resp.ok) {
            total.emails++;
            enviouAlgum = true;
          } else {
            total.erros++;
            console.error(
              `[relatorios] o Resend recusou (${resp.status}):`,
              (await resp.text().catch(() => "")).slice(0, 300),
            );
          }
        }
        if (enviouAlgum)
          await banco
            .from("relatorios_gerados")
            .update({ email_enviado_em: new Date().toISOString() })
            .eq("id", id);
      } else if (ag.enviar_email && !resend) {
        console.warn("[relatorios] sem RESEND_API_KEY: e-mail não enviado.");
      }
    } catch (e) {
      total.erros++;
      console.error(
        "[relatorios] falha em um cliente:",
        e instanceof Error ? e.message : "erro",
      );
    }
  }
  return total;
}
