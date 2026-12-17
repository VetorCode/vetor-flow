"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FotoAssinatura, type AtualizarFotoAssinatura } from "@/components/foto-assinatura";
import { copiarAssinatura, PreviaAssinatura, useProporcaoDaImagem } from "@/components/previa-assinatura";
import { Input } from "@/components/ui/input";
import { dadosProfissionais, NOME_EXEMPLO, renderizarAssinatura, type DadosInstitucionais, type MarcaDaAssinatura } from "@/lib/assinatura-email";

const campos = [
  { nome: "nome", rotulo: "Nome profissional", max: 120, tipo: "text", autocomplete: "name" },
  { nome: "email", rotulo: "E-mail", max: 254, tipo: "email", autocomplete: "email" },
  { nome: "cargo", rotulo: "Função", max: 100, tipo: "text", autocomplete: "organization-title" },
  { nome: "departamento", rotulo: "Departamento", max: 100, tipo: "text", autocomplete: "off" },
  { nome: "telefone", rotulo: "Telefone profissional", max: 40, tipo: "tel", autocomplete: "off" },
] as const;

const instalacoes = [
  {
    programa: "Gmail",
    passos: ["Abra Configurações e clique em Ver todas as configurações.", "Na aba Geral, vá até Assinatura e clique em Criar nova.", "Cole a assinatura e clique em Salvar alterações."],
    ajuda: "https://support.google.com/mail/answer/8395?hl=pt-BR",
  },
  {
    programa: "Outlook",
    passos: ["Abra Configurações e entre em Contas › Assinaturas.", "Crie uma assinatura e cole no campo de texto.", "Escolha a assinatura como padrão e salve."],
  },
  {
    programa: "Mail do Mac",
    passos: ["Abra Mail › Ajustes › Assinaturas.", "Desmarque a opção de usar sempre a fonte padrão.", "Crie uma assinatura com o botão + e cole."],
  },
];

export function GeradorAssinatura({ empresa, marca, kit, redes, nome, email, atualizarFoto }: {
  empresa: string;
  marca: DadosInstitucionais;
  kit: MarcaDaAssinatura;
  redes: Record<string, unknown>;
  nome: string;
  email: string;
  atualizarFoto?: AtualizarFotoAssinatura;
}) {
  const [dados, setDados] = useState({ nome, email, cargo: "", departamento: "", telefone: "" });
  const [foto, setFoto] = useState(kit.foto ?? null);
  const [aguardandoFoto, setAguardandoFoto] = useState(false);
  const [estado, setEstado] = useState<"pronto" | "copiando" | "copiada" | "falhou">("pronto");
  const previaRef = useRef<HTMLDivElement>(null);
  const proporcaoDoLogo = useProporcaoDaImagem(kit.logo || marca.logo_url);
  const validacao = dadosProfissionais.safeParse(dados);
  const previa = renderizarAssinatura(empresa, marca, dados, redes, { ...kit, foto, proporcaoDoLogo });

  async function copiar() {
    if (!validacao.success || aguardandoFoto || estado === "copiando") return;
    setEstado("copiando");
    try {
      await copiarAssinatura(previa.html, previa.texto);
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
      <header className="grid gap-1">
        <h1 className="text-[26px] leading-[1.12] font-bold tracking-tight">Assinatura de e-mail</h1>
        <p className="text-sm leading-5 text-muted-foreground">{empresa}</p>
      </header>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Card role="region" className="border-border/70 p-4" aria-labelledby="t-dados">
          <h2 id="t-dados" className="text-base leading-5 font-semibold tracking-tight">Seus dados</h2>
          <fieldset disabled={estado === "copiando"} className="grid gap-4">
            {atualizarFoto ? (
              <FotoAssinatura
                foto={foto}
                aoAlterar={(url) => { setFoto(url); setEstado("pronto"); }}
                publicar={atualizarFoto}
                aoAguardar={setAguardandoFoto}
              />
            ) : (
              <p className="text-xs text-muted-foreground">O envio de foto está indisponível neste ambiente.</p>
            )}
            {campos.map(({ nome, rotulo, max, tipo, autocomplete }) => (
              <label key={nome} className="grid gap-1 text-sm leading-5 font-medium">
                {rotulo}
                <Input
                  className="h-9"
                  type={tipo}
                  maxLength={max}
                  autoComplete={autocomplete}
                  required={nome === "nome" || nome === "email"}
                  placeholder={nome === "nome" ? NOME_EXEMPLO : undefined}
                  value={dados[nome]}
                  onChange={(event) => {
                    setDados({ ...dados, [nome]: event.target.value });
                    setEstado("pronto");
                  }}
                />
              </label>
            ))}
          </fieldset>
          {!validacao.success && (
            <p role="status" className="text-sm text-destructive">{validacao.error.issues[0].message}</p>
          )}
        </Card>
        <div className="grid min-w-0 gap-4">
          <PreviaAssinatura
            titulo="Sua assinatura"
            html={previa.html}
            remetente={dados.nome.trim() || NOME_EXEMPLO}
            email={dados.email}
            refConteudo={previaRef}
            acoes={(
              <Button className="h-9" onClick={copiar} disabled={!validacao.success || aguardandoFoto || estado === "copiando"}>
                {estado === "copiada" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                {estado === "copiando" ? "Copiando…" : estado === "copiada" ? "Copiada" : "Copiar assinatura"}
              </Button>
            )}
          />
          <div role="status" className="text-sm leading-5 empty:hidden">
            {estado === "copiada" && "Assinatura copiada. Agora é só colar no seu programa de e-mail."}
            {estado === "falhou" && (
              <span className="flex flex-wrap items-center gap-3">
                O navegador bloqueou a cópia. Selecione a prévia e copie pelo teclado.
                <Button size="sm" variant="outline" onClick={selecionarPrevia}>Selecionar prévia</Button>
              </span>
            )}
          </div>
          <Card role="region" className="border-border/70 p-4" aria-labelledby="t-instalar">
            <h2 id="t-instalar" className="text-base leading-5 font-semibold tracking-tight">Como instalar</h2>
            <div className="grid gap-5 md:grid-cols-3">
              {instalacoes.map(({ programa, passos, ajuda }) => (
                <div key={programa} className="grid content-start gap-2">
                  <h3 className="text-sm leading-5 font-semibold">{programa}</h3>
                  <ol className="grid list-decimal gap-1 pl-4 text-sm leading-5 text-muted-foreground">
                    {passos.map((passo) => <li key={passo}>{passo}</li>)}
                  </ol>
                  {ajuda && <a className="w-fit text-sm font-medium text-primary underline underline-offset-4" href={ajuda} target="_blank" rel="noreferrer">Ajuda do Gmail</a>}
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
