"use client";

import { useRef, useState } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dadosProfissionais, fotoPublicaDaAssinatura, NOME_EXEMPLO, renderizarAssinatura, type DadosInstitucionais } from "@/lib/assinatura-email";

const campos = [
  { nome: "nome", rotulo: "Nome profissional", max: 120, tipo: "text", autocomplete: "name" },
  { nome: "cargo", rotulo: "Cargo", max: 100, tipo: "text", autocomplete: "organization-title" },
  { nome: "departamento", rotulo: "Departamento", max: 100, tipo: "text", autocomplete: "off" },
  { nome: "telefone", rotulo: "Telefone profissional", max: 40, tipo: "tel", autocomplete: "off" },
] as const;

export function GeradorAssinatura({ empresa, marca, redes, nome, email }: {
  empresa: string;
  marca: DadosInstitucionais;
  redes: Record<string, unknown>;
  nome: string;
  email: string;
}) {
  const [dados, setDados] = useState({ nome, email, cargo: "", departamento: "", telefone: "", foto_url: "" });
  const [estado, setEstado] = useState<"pronto" | "copiando" | "copiada" | "falhou">("pronto");
  const previaRef = useRef<HTMLDivElement>(null);
  const validacao = dadosProfissionais.safeParse(dados);
  const erroFoto = dados.foto_url.trim() && !fotoPublicaDaAssinatura(dados.foto_url, marca.site);
  const previa = renderizarAssinatura(empresa, marca, dados, redes);

  async function copiar() {
    if (!validacao.success || erroFoto || estado === "copiando") return;
    setEstado("copiando");
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([previa.html], { type: "text/html" }),
          "text/plain": new Blob([previa.texto], { type: "text/plain" }),
        }),
      ]);
      setEstado("copiada");
    } catch {
      setEstado("falhou");
    }
  }

  function selecionarPrevia() {
    const selecao = window.getSelection();
    if (!previaRef.current || !selecao) return;
    previaRef.current.focus();
    const intervalo = document.createRange();
    intervalo.selectNodeContents(previaRef.current);
    selecao.removeAllRanges();
    selecao.addRange(intervalo);
  }

  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Assinatura de e-mail</h1>
        <p className="text-sm text-muted-foreground">{empresa}</p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section className="grid gap-4 rounded-xl border bg-card p-5" aria-labelledby="t-dados">
          <h2 id="t-dados" className="text-sm font-semibold">Dados profissionais</h2>
          <fieldset disabled={estado === "copiando"} className="grid gap-4">
            {campos.map(({ nome, rotulo, max, tipo, autocomplete }) => (
              <label key={nome} className="grid gap-1.5 text-sm font-medium">
                {rotulo}
                <Input
                  type={tipo}
                  maxLength={max}
                  autoComplete={autocomplete}
                  required={nome === "nome"}
                  placeholder={nome === "nome" ? NOME_EXEMPLO : undefined}
                  value={dados[nome]}
                  onChange={(event) => {
                    setDados({ ...dados, [nome]: event.target.value });
                    setEstado("pronto");
                  }}
                />
              </label>
            ))}
            <label className="grid gap-1.5 text-sm font-medium">
              E-mail da conta
              <Input type="email" value={email} readOnly />
            </label>
            <label className="grid gap-1.5 text-sm font-medium">
              Foto pública (opcional)
              <Input
                inputMode="url"
                maxLength={500}
                value={dados.foto_url}
                aria-describedby="ajuda-foto-assinatura"
                aria-invalid={Boolean(erroFoto)}
                onChange={(event) => {
                  setDados({ ...dados, foto_url: event.target.value });
                  setEstado("pronto");
                }}
              />
              <span id="ajuda-foto-assinatura" className="text-xs font-normal text-muted-foreground">
                Use um link público permanente do site da empresa ou do perfil Google. A foto fica visível aos destinatários.
              </span>
            </label>
          </fieldset>
          {!validacao.success && (
            <p role="status" className="text-sm text-destructive">{validacao.error.issues[0].message}</p>
          )}
          {erroFoto && <p role="status" className="text-sm text-destructive">Informe uma URL pública válida para a foto ou deixe o campo em branco.</p>}
        </section>
        <section className="min-w-0 rounded-xl border bg-card p-5" aria-labelledby="t-previa">
          <h2 id="t-previa" className="mb-4 text-sm font-semibold">Prévia da assinatura</h2>
          <div
            ref={previaRef}
            tabIndex={-1}
            className="overflow-auto rounded-md border bg-white p-4"
            dangerouslySetInnerHTML={{ __html: previa.html }}
          />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={copiar} disabled={!validacao.success || Boolean(erroFoto) || estado === "copiando"}>
              <Copy aria-hidden="true" /> {estado === "copiando" ? "Copiando…" : "Copiar assinatura"}
            </Button>
            {estado === "falhou" && (
              <Button variant="outline" onClick={selecionarPrevia}>Selecionar prévia</Button>
            )}
          </div>
          <div className="mt-2 min-h-5 text-sm" role="status">
            {estado === "copiada" && "Assinatura copiada."}
            {estado === "falhou" && "O navegador não permitiu copiar. Selecione a prévia e use o comando de copiar do seu dispositivo."}
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            No Gmail, abra Configurações, crie uma assinatura e cole a prévia no editor.{" "}
            <a className="font-medium text-primary underline" href="https://support.google.com/mail/answer/8395?hl=pt-BR" target="_blank" rel="noreferrer">Ver instruções do Gmail</a>
          </p>
        </section>
      </div>
    </div>
  );
}
