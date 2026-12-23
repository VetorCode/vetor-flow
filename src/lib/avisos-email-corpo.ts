import { linkDaNotificacao } from "@/lib/notificacoes";

/** Corpo dos e-mails de aviso (funções puras, sem acesso ao servidor). */

type Aviso = {
  tipo: string;
  titulo: string;
  texto: string | null;
  pedido_id: string | null;
  peca_id: string | null;
  tarefa_id: string | null;
  cliente_id?: string | null;
};

export function escaparHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Corpo do e-mail: título, texto e um botão que leva direto para a tarefa. */
export function montarEmail(
  aviso: Pick<Aviso, "titulo" | "texto">,
  link: string,
  nome: string,
) {
  const ola = nome ? `Olá, ${escaparHtml(nome.split(" ")[0])}!` : "Olá!";
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f6f7f9;font-family:Arial,Helvetica,sans-serif;color:#111827">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;border:1px solid #e5e7eb">
<tr><td style="padding:28px">
<p style="margin:0 0 8px;font-size:14px;color:#6b7280">${ola}</p>
<h1 style="margin:0 0 12px;font-size:18px;line-height:1.35">${escaparHtml(aviso.titulo)}</h1>
${aviso.texto ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#374151">${escaparHtml(aviso.texto)}</p>` : ""}
<a href="${escaparHtml(link)}" style="display:inline-block;background:#377c73;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:11px 20px;border-radius:8px">Abrir no Vetor Flow</a>
<p style="margin:24px 0 0;font-size:12px;color:#9ca3af">Você recebe este aviso porque faz parte da equipe ou é cliente no Vetor Flow. Para parar de receber e-mails, desligue a opção em Meu perfil.</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${ola}\n\n${aviso.titulo}\n${aviso.texto ? `${aviso.texto}\n` : ""}\nAbrir: ${link}\n\nPara parar de receber e-mails, desligue a opção em Meu perfil.`;
  return { html, text };
}

/** Endereço completo do aviso (os clientes caem no portal; a equipe, na tarefa). */
export function enderecoDoAviso(
  site: string,
  aviso: Pick<
    Aviso,
    "tipo" | "pedido_id" | "peca_id" | "tarefa_id" | "cliente_id"
  >,
  /** Quem recebe é o cliente: o e-mail leva às telas do portal (as da equipe dão 404 para ele). */
  portal = false,
) {
  return `${site.replace(/\/$/, "")}${linkDaNotificacao({ ...aviso, portal })}`;
}
