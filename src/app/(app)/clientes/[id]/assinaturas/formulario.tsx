"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Info } from "lucide-react";
import { Tabs } from "radix-ui";
import { limpar } from "@/components/aviso-sair-sem-salvar";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { FotoAssinatura } from "@/components/foto-assinatura";
import { imagemDoMonograma, MiniaturaAssinatura, PreviaAssinatura, useProporcaoDaImagem } from "@/components/previa-assinatura";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { dadosProfissionais, NOME_EXEMPLO, renderizarAssinatura, type DadosInstitucionais, type MarcaDaAssinatura } from "@/lib/assinatura-email";
import {
  corSobre, LAYOUTS_ASSINATURA, NOMES_DOS_LAYOUTS, usaTextura,
  type LayoutAssinatura, type ModeloAssinatura, type TexturaAssinatura,
} from "@/lib/assinatura-modelo";
import type { EstadoAcao } from "@/lib/erros-banco";
import { cn } from "@/lib/utils";
import { baixarZip, FilaDeAssinaturas, type AssinaturaNaFila } from "./fila";
import { PainelDoLote, useLote, type EnviarPessoa } from "./lote";

const camposDaPessoa = [
  ["nome", "Nome", "text", 120],
  ["cargo", "Função", "text", 100],
  ["departamento", "Departamento", "text", 100],
  ["email", "E-mail", "email", 254],
  ["telefone", "Telefone", "tel", 40],
] as const;

// O React reinicia o formulário depois do envio e desmarcaria as escolhas. Fora dele, os
// seletores seguem só o estado da tela; quem viaja no envio são os campos ocultos.
const SEM_FORMULARIO = "seletores-da-assinatura";
const abas = [["pessoa", "Pessoa"], ["visual", "Visual"], ["textos", "Logo e rodapé"], ["portal", "Portal"]] as const;
const opcao = "relative cursor-pointer rounded-lg border border-border/70 bg-card transition-colors hover:border-primary/40 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

export function FormularioAssinatura({
  empresa, redes, kit, ativa, habilitada, somentePrevia, inicial, perfil, acao,
  modelos, destaques, layoutSalvo, destaqueSalvo, fundoSalvo, texturaSalva, texturas, texturaIndisponivel,
  fila, publicar, retirar, papel = "agencia", clienteOpera = false,
}: {
  empresa: string;
  redes: Record<string, unknown>;
  kit: MarcaDaAssinatura & { variante?: string };
  ativa: boolean;
  habilitada: boolean;
  somentePrevia: boolean;
  inicial: DadosInstitucionais;
  modelos: ModeloAssinatura[];
  destaques: string[];
  layoutSalvo: LayoutAssinatura;
  destaqueSalvo: string;
  fundoSalvo: string;
  texturaSalva: TexturaAssinatura;
  texturas: Record<Exclude<TexturaAssinatura, "nenhuma">, string> | null;
  texturaIndisponivel: boolean;
  perfil: { nome: string; email: string };
  fila: { itens: AssinaturaNaFila[]; disponivel: boolean; erro: string | null };
  publicar: (form: FormData) => Promise<EstadoAcao>;
  retirar: (id: string) => Promise<EstadoAcao>;
  acao: (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;
  /** "cliente": o próprio cliente opera pelo portal (sem a aba que libera o gerador). */
  papel?: "agencia" | "cliente";
  /** A agência liberou o cliente para criar e publicar as assinaturas sozinho. */
  clienteOpera?: boolean;
}) {
  const [foto, setFoto] = useState<string | null>(null);
  const [marca, setMarca] = useState(inicial);
  const [pessoa, setPessoa] = useState({ ...perfil, cargo: "", departamento: "", telefone: "" });
  const [aba, setAba] = useState("pessoa");
  const [modo, setModo] = useState<"uma" | "planilha">("uma");
  const lote = useLote();
  const router = useRouter();
  const [publicando, iniciarPublicacao] = useTransition();
  const [publicacao, setPublicacao] = useState<EstadoAcao>({});
  const [rodada, setRodada] = useState(0);
  const [layout, setLayout] = useState(layoutSalvo);
  const [destaque, setDestaque] = useState(destaqueSalvo);
  const [fundoModelo, setFundoModelo] = useState(fundoSalvo);
  const [textura, setTextura] = useState(texturaSalva);
  const proporcaoDoLogo = useProporcaoDaImagem(kit.logo || marca.logo_url);

  const liberada = habilitada && ativa;
  const alterada = layout !== layoutSalvo || destaque !== destaqueSalvo || fundoModelo !== fundoSalvo
    || textura !== texturaSalva || marca.logo_url !== inicial.logo_url || marca.rodape !== inicial.rodape;
  const semTextura = !usaTextura(layout);
  const desenhar = (modelo: LayoutAssinatura) => renderizarAssinatura(
    empresa, { ...marca, site: inicial.site, localizacao: inicial.localizacao }, pessoa, redes, {
      ...kit, cor: destaque || kit.cor, layout: modelo, proporcaoDoLogo, foto, fundoModelo,
      textura: textura !== "nenhuma" && texturas ? { url: texturas[textura], repetida: textura === "padrao" } : null,
    },
  );

  function montarEnvio(dados: typeof pessoa, imagem: Blob | null, emLote: boolean) {
    const form = new FormData();
    const valores = {
      nome: dados.nome, email: dados.email, cargo: dados.cargo, departamento: dados.departamento, telefone: dados.telefone,
      layout_modelo: layout, cor_destaque: destaque, fundo_modelo: fundoModelo, textura_modelo: textura,
      logo_url: marca.logo_url, rodape: marca.rodape, lote: emLote ? "1" : "",
    };
    for (const [campo, valor] of Object.entries(valores)) form.set(campo, valor);
    if (imagem) form.set("foto", new File([imagem], "foto.png", { type: "image/png" }));
    return form;
  }

  const enviarDaPlanilha: EnviarPessoa = async (dados, imagem) => {
    const { monograma } = renderizarAssinatura(empresa, { ...marca, site: inicial.site, localizacao: inicial.localizacao }, dados, redes, {
      ...kit, cor: destaque || kit.cor, layout, fundoModelo,
    });
    return publicar(montarEnvio(dados, imagem ?? (monograma && await imagemDoMonograma(monograma)), true));
  };

  async function aoPublicarPlanilha() {
    setPublicacao({});
    await lote.publicar(enviarDaPlanilha);
    limpar();
    router.refresh();
    document.getElementById("fila-de-assinaturas")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start",
    });
  }

  function aoPublicar() {
    const validacao = dadosProfissionais.safeParse(pessoa);
    if (!validacao.success) {
      setPublicacao({ erro: validacao.error.issues[0].message });
      setAba("pessoa");
      return;
    }
    setPublicacao({});
    iniciarPublicacao(async () => {
      try {
        const { monograma } = desenhar(layout);
        const imagem = foto ? await (await fetch(foto)).blob() : monograma && await imagemDoMonograma(monograma);
        const resposta = await publicar(montarEnvio(pessoa, imagem, false));
        setPublicacao(resposta);
        if (resposta.erro) return;
        // Próxima pessoa: limpa os dados e mantém o visual escolhido.
        setPessoa({ nome: "", email: "", cargo: "", departamento: "", telefone: "" });
        setFoto(null);
        setRodada((atual) => atual + 1);
        setAba("pessoa");
        limpar();
        const calmo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        document.getElementById("fila-de-assinaturas")?.scrollIntoView({ behavior: calmo ? "auto" : "smooth", block: "start" });
      } catch {
        setPublicacao({ erro: "Não foi possível publicar a assinatura. Tente de novo." });
      }
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <FormAcao acao={acao} mostrarOk className="flex flex-col gap-4">
        <input type="hidden" name="layout_modelo" value={layout} />
        <input type="hidden" name="cor_destaque" value={destaque} />
        <input type="hidden" name="fundo_modelo" value={fundoModelo} />
        <input type="hidden" name="textura_modelo" value={textura} />

        {/* A resposta do envio aparece logo abaixo desta barra (FormAcao a desenha com ordem 0). */}
        <div className="-order-1 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="t-assinaturas" className="text-lg leading-6 font-semibold tracking-tight">Assinaturas de e-mail</h2>
            {somentePrevia && <span className="rounded-full bg-muted px-2 py-1 text-xs leading-4 font-medium text-muted-foreground">Somente prévia</span>}
          </div>
          {!somentePrevia && papel === "cliente" && (
            <BotaoEnviar name="operacao" value="salvar" variante="outline">Salvar modelo</BotaoEnviar>
          )}
          {!somentePrevia && (
            modo === "planilha" ? (
              <Button type="button" className="h-9" onClick={aoPublicarPlanilha} disabled={lote.publicando || !lote.aPublicar || !fila.disponivel}
                aria-describedby={fila.disponivel ? undefined : "motivo-sem-publicar"}>
                {lote.publicando
                  ? `Publicando ${lote.feitas + lote.falhas} de ${lote.feitas + lote.falhas + lote.aPublicar}…`
                  : lote.aPublicar ? `Publicar ${lote.aPublicar} ${lote.aPublicar === 1 ? "assinatura" : "assinaturas"}` : "Publicar planilha"}
              </Button>
            ) : (
              <Button type="button" className="h-9" onClick={aoPublicar} disabled={publicando || !fila.disponivel}
                aria-describedby={fila.disponivel ? undefined : "motivo-sem-publicar"}>
                {publicando ? "Publicando…" : "Publicar assinatura"}
              </Button>
            )
          )}
        </div>
        <div role="status" className="order-1 text-sm text-accent-foreground empty:hidden">{publicacao.ok}</div>
        {publicacao.erro && <p role="alert" className="order-1 text-sm text-destructive">{publicacao.erro}</p>}

        {!somentePrevia && !fila.disponivel && (
          <p id="motivo-sem-publicar" className="order-1 flex items-start gap-2 rounded-lg border border-border/70 bg-muted/60 px-3 py-2 text-sm leading-5 text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Publicar está desativado: falta aplicar a migração de assinaturas publicadas neste banco.
          </p>
        )}
        {somentePrevia && (
          <p className="order-1 flex items-start gap-2 rounded-lg border border-border/70 bg-muted/60 px-3 py-2 text-sm leading-5 text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            Você pode experimentar os modelos, mas salvar e publicar dependem da migração de assinaturas neste banco.
          </p>
        )}

        <div className="order-2 grid items-start gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
          <Tabs.Root value={aba} onValueChange={setAba} className="min-w-0 rounded-xl border border-border/70 bg-card">
            <Tabs.List aria-label="Configuração da assinatura" className="flex gap-4 overflow-x-auto border-b border-border/70 px-4">
              {abas.filter(([valor]) => papel === "agencia" || valor !== "portal").map(([valor, rotulo]) => (
                <Tabs.Trigger key={valor} value={valor} className="-mb-px border-b-2 border-transparent py-3 text-sm leading-5 font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-[state=active]:border-primary data-[state=active]:text-foreground">
                  {rotulo}
                </Tabs.Trigger>
              ))}
            </Tabs.List>

            {/* forceMount mantém os campos no envio mesmo com a aba escondida. */}
            <Tabs.Content forceMount value="pessoa" className="grid gap-4 p-4 outline-none data-[state=inactive]:hidden"
              onKeyDown={(event) => {
                // Enter aqui não pode enviar o formulário do modelo do portal.
                if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
              }}
            >
              <div role="group" aria-label="Quantas assinaturas" className="flex w-fit rounded-lg bg-muted p-1">
                {([["uma", "Uma pessoa"], ["planilha", "Planilha"]] as const).map(([valor, rotulo]) => (
                  <button key={valor} type="button" aria-pressed={modo === valor} disabled={lote.publicando}
                    onClick={() => { setModo(valor); setPublicacao({}); }}
                    className={cn(
                      "h-7 rounded-sm px-3 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
                      modo === valor ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}>{rotulo}</button>
                ))}
              </div>
              {modo === "planilha" ? (
                <PainelDoLote lote={lote}
                  aoVer={(linha) => {
                    setPessoa({ nome: linha.nome, email: linha.email, cargo: linha.cargo, departamento: linha.departamento, telefone: linha.telefone });
                    setFoto(linha.urlDaFoto);
                  }}
                  aoBaixar={(ids) => baixarZip(fila.itens.filter((item) => ids.includes(item.id)), "assinaturas-publicadas.zip")} />
              ) : <>
              <FotoAssinatura key={rodada} foto={foto} aoAlterar={setFoto} />
              {camposDaPessoa.map(([campo, rotulo, tipo, max]) => (
                <label key={campo} className="grid gap-1 text-sm leading-5 font-medium">
                  {rotulo}
                  {/* Texto simples: um e-mail incompleto não pode travar o salvamento do modelo. */}
                  <Input type="text" inputMode={tipo === "text" ? undefined : tipo} className="h-9" maxLength={max} autoComplete="off"
                    placeholder={campo === "nome" ? NOME_EXEMPLO : undefined} value={pessoa[campo]} disabled={publicando}
                    onChange={(event) => setPessoa({ ...pessoa, [campo]: event.target.value })} />
                </label>
              ))}
              </>}
            </Tabs.Content>

            <Tabs.Content forceMount value="visual" className="grid gap-6 p-4 outline-none data-[state=inactive]:hidden">
              <fieldset>
                <legend className="mb-2 text-sm leading-5 font-semibold">Modelo</legend>
                <div className="grid grid-cols-2 gap-3">
                  {LAYOUTS_ASSINATURA.map((valor) => (
                    <label key={valor} className={cn(opcao, "overflow-hidden p-1")}>
                      <input type="radio" form={SEM_FORMULARIO} name="seletor-layout" className="sr-only" value={valor} checked={layout === valor} onChange={() => setLayout(valor)} />
                      <MiniaturaAssinatura html={desenhar(valor).corpo} fundo={fundoModelo} />
                      <span className="flex h-7 items-center justify-between px-2 text-xs font-medium">
                        {NOMES_DOS_LAYOUTS[valor]}{layout === valor && <Check className="size-3.5 text-primary" aria-hidden="true" />}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm leading-5 font-semibold">Cor de destaque</legend>
                <div className="flex flex-wrap gap-2">
                  {["", ...destaques].map((valor) => {
                    const cor = valor || kit.cor || "#374151";
                    return (
                      <label key={valor || "marca"} title={valor || "Cor da marca"} className="relative grid size-9 cursor-pointer place-items-center rounded-full border border-black/10 ring-offset-2 ring-offset-card has-checked:ring-2 has-checked:ring-primary has-focus-visible:ring-2 has-focus-visible:ring-ring" style={{ backgroundColor: cor }}>
                        <input type="radio" form={SEM_FORMULARIO} name="seletor-destaque" className="sr-only" value={valor} checked={destaque === valor} onChange={() => setDestaque(valor)} />
                        <span className="sr-only">{valor ? `Cor ${valor}` : "Cor da marca"}</span>
                        {destaque === valor && <Check className="size-4" style={{ color: corSobre(cor) }} aria-hidden="true" />}
                      </label>
                    );
                  })}
                </div>
                {!destaques.length && <p className="mt-2 text-xs leading-4 text-muted-foreground">Cadastre mais cores no Kit de marca para ter outras opções.</p>}
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm leading-5 font-semibold">Fundo</legend>
                <div className="flex flex-wrap gap-2">
                  {modelos.map((modelo) => (
                    <label key={modelo.cor} className={cn(opcao, "flex h-9 items-center gap-2 px-2 text-xs font-medium has-checked:bg-accent/50")}>
                      <input type="radio" form={SEM_FORMULARIO} name="seletor-fundo" className="sr-only" value={modelo.cor} checked={fundoModelo === modelo.cor} onChange={() => setFundoModelo(modelo.cor)} />
                      <span aria-hidden="true" className="size-5 rounded-sm border border-black/10" style={{ backgroundColor: modelo.cor }} />
                      {modelo.nome}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-2 text-sm leading-5 font-semibold">Textura atrás do logo</legend>
                <div className="grid grid-cols-3 gap-2">
                  {([["nenhuma", "Nenhuma"], ["contorno", "Contorno"], ["padrao", "Repetida"]] as const).map(([valor, rotulo]) => {
                    const imagem = valor === "nenhuma" ? null : texturas?.[valor];
                    return (
                      <label key={valor} className={cn(opcao, "grid gap-1 p-1 text-center text-xs font-medium has-disabled:cursor-not-allowed has-disabled:opacity-50")}>
                        <input type="radio" form={SEM_FORMULARIO} name="seletor-textura" className="sr-only" value={valor} checked={textura === valor}
                          disabled={semTextura || (valor !== "nenhuma" && !imagem)} onChange={() => setTextura(valor)} />
                        <span aria-hidden="true" className="h-10 rounded-sm border border-black/10"
                          style={{ backgroundColor: fundoModelo, backgroundImage: imagem ? `url("${imagem}")` : undefined, backgroundSize: valor === "padrao" ? "64px 40px" : "32px 32px", backgroundPosition: "center", backgroundRepeat: valor === "padrao" ? "repeat" : "no-repeat" }} />
                        <span className="py-1 leading-4">{rotulo}</span>
                      </label>
                    );
                  })}
                </div>
                {(semTextura || !texturas) && (
                  <p className="mt-2 text-xs leading-4 text-muted-foreground">
                    {semTextura ? `O modelo ${NOMES_DOS_LAYOUTS[layout]} não usa textura.`
                      : texturaIndisponivel ? "Não foi possível gerar a textura do ícone."
                        : "Adicione um ícone no Kit de marca para usar texturas."}
                  </p>
                )}
              </fieldset>
            </Tabs.Content>

            <Tabs.Content forceMount value="textos" className="grid gap-4 p-4 outline-none data-[state=inactive]:hidden">
              {kit.variante && (
                <p className="text-sm leading-5 text-muted-foreground">Usando o kit de marca: {kit.variante}{kit.icone ? " e ícone da empresa." : "."}</p>
              )}
              <label className="grid gap-1 text-sm leading-5 font-medium">
                Logo alternativo (URL)
                <Input className="h-9" name="logo_url" inputMode="url" maxLength={500} placeholder="https://" value={marca.logo_url}
                  aria-describedby="ajuda-logo-assinatura"
                  onChange={(event) => setMarca({ ...marca, logo_url: event.target.value })} />
                <span id="ajuda-logo-assinatura" className="text-xs leading-4 font-normal text-muted-foreground">
                  Só entra quando o kit não tem logo compatível. PNG ou JPEG público no domínio do site.
                </span>
              </label>
              <label className="grid gap-1 text-sm leading-5 font-medium">
                Rodapé
                <textarea name="rodape" rows={4} maxLength={500} value={marca.rodape}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
                  onChange={(event) => setMarca({ ...marca, rodape: event.target.value })} />
                <span className="text-xs leading-4 font-normal text-muted-foreground">Aparece antes do aviso de confidencialidade.</span>
              </label>
            </Tabs.Content>

            <Tabs.Content forceMount value="portal" className="grid gap-4 p-4 outline-none data-[state=inactive]:hidden">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm leading-5 font-semibold">Gerador no portal do cliente</h3>
                <span className={cn(
                  "rounded-full px-2 py-1 text-xs leading-4 font-medium",
                  liberada ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
                )}>{liberada ? "Liberado" : "Fechado"}</span>
              </div>
              <p className="text-sm leading-5 text-muted-foreground">
                Com o gerador liberado, cada pessoa da empresa monta a própria assinatura com este modelo. A fila de publicadas não aparece para o cliente.
              </p>
              {!ativa && <p className="text-sm leading-5 text-muted-foreground">A empresa precisa estar ativa para liberar o gerador.</p>}
              {alterada && !somentePrevia && <p className="text-xs leading-4 font-medium text-warning">O modelo do portal tem alterações não salvas.</p>}
              {!somentePrevia && habilitada && (
                <div className="grid gap-2 rounded-lg border border-border/70 bg-muted/40 p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm leading-5 font-semibold">Cliente cria e publica sozinho</h4>
                    <span className={cn(
                      "rounded-full px-2 py-1 text-xs leading-4 font-medium",
                      clienteOpera ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
                    )}>{clienteOpera ? "Liberado" : "Bloqueado"}</span>
                  </div>
                  <p className="text-sm leading-5 text-muted-foreground">
                    Liberado, a empresa edita o modelo, publica assinaturas (uma a uma ou por planilha) e vê a fila no portal, sem a equipe da agência. Bloqueado, cada pessoa só gera a própria assinatura.
                  </p>
                  <div>
                    {clienteOpera
                      ? <BotaoEnviar name="operacao" value="bloquear_cliente" variante="outline">Bloquear edição pelo cliente</BotaoEnviar>
                      : <BotaoEnviar name="operacao" value="liberar_cliente" variante="outline" disabled={!ativa}>Liberar edição pelo cliente</BotaoEnviar>}
                  </div>
                </div>
              )}
              {!somentePrevia && (
                <div className="flex flex-wrap gap-2">
                  {/* Salvar vem primeiro: é o botão que o Enter aciona. */}
                  <BotaoEnviar name="operacao" value="salvar" variante="outline">Salvar modelo</BotaoEnviar>
                  {habilitada
                    ? <BotaoEnviar name="operacao" value="desabilitar" variante="outline">Fechar no portal</BotaoEnviar>
                    : <BotaoEnviar name="operacao" value="habilitar" variante="outline" disabled={!ativa}>Liberar no portal</BotaoEnviar>}
                </div>
              )}
            </Tabs.Content>
          </Tabs.Root>

          <PreviaAssinatura
            className="lg:sticky lg:top-4"
            titulo="Prévia"
            html={desenhar(layout).html}
            remetente={pessoa.nome.trim() || NOME_EXEMPLO}
            email={pessoa.email}
          />
        </div>
      </FormAcao>
      <FilaDeAssinaturas itens={fila.itens} nova={publicacao.id ?? null} erro={fila.erro} retirar={retirar} />
    </div>
  );
}
