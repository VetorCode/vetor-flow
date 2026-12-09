import { escaparHtml } from "@/lib/avisos-email-corpo";
import { rotuloDoMes, type Relatorio } from "./index";

/** Partes puras do envio automático (sem acesso ao servidor, testáveis). */

export function hojeEmSaoPaulo(agora = new Date()) {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Versão do relatório para quem não vê o contrato: sem franquia, entregáveis e atrasos. */
export function semContrato(r: Relatorio): Relatorio {
  return {
    ...r,
    franquia: undefined,
    entregaveis: undefined,
    atrasos: undefined,
  } as Relatorio;
}

export function emailDoRelatorio(
  nomeCliente: string,
  competencia: string,
  link: string,
) {
  const mes = rotuloDoMes(competencia);
  const titulo = `Relatório de ${mes} · ${nomeCliente}`;
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">
<tr><td style="padding:28px">
<h1 style="margin:0 0 12px;font-size:18px;line-height:1.35">${escaparHtml(titulo)}</h1>
<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#374151">O relatório de ${escaparHtml(mes)} já está pronto. O PDF segue em anexo. Se preferir, veja os gráficos direto no sistema.</p>
<a href="${escaparHtml(link)}" style="display:inline-block;background:#377c73;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:11px 20px;border-radius:8px">Ver relatório</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${titulo}\n\nO relatório de ${mes} já está pronto. O PDF segue em anexo.\nVer no sistema: ${link}`;
  return { titulo, html, text };
}
