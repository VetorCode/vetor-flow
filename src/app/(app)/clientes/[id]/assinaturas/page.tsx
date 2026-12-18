import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { coresDaImagemDaAssinatura, texturasDaAssinatura } from "@/lib/assinatura-arte";
import { destaquesDaAssinatura, layoutDaAssinatura, modelosDaAssinatura } from "@/lib/assinatura-modelo";
import { baixarDoKit, identidadeDaAssinatura } from "@/lib/assinatura-kit";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { carregarCliente } from "../../dados";
import { salvarAssinatura } from "./actions";
import { carregarFila } from "./fila-dados";
import { acessoAssinatura } from "./acesso";
import { FormularioAssinatura } from "./formulario";
import { publicarAssinatura, retirarAssinatura } from "./publicadas-actions";

export const metadata: Metadata = { title: "Assinaturas da empresa" };
// A ficha dinâmica precisa resolver a empresa e a autorização antes de navegar.
export const instant = false;

export default function AssinaturasPage({ params }: PageProps<"/clientes/[id]/assinaturas">) {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Carregando configuração…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: Pick<PageProps<"/clientes/[id]/assinaturas">, "params">) {
  const { id } = await params;
  const { cliente, agencia, podeEditar } = await carregarCliente(id);
  if (!podeEditar) notFound();
  const acesso = await acessoAssinatura(cliente.id);
  if (acesso === "negado") notFound();

  const supabase = await criarClienteServidor();
  const consultar = (campos: string) => supabase
    .from("assinaturas_email")
    .select(campos)
    .eq("agencia_id", agencia)
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .maybeSingle()
    .overrideTypes<{
      logo_url: string; rodape: string; habilitada: boolean; fundo_modelo?: string; textura_modelo?: string;
      layout_modelo?: string; cor_destaque?: string; cliente_opera?: boolean;
    }, { merge: false }>();
  const campos = "logo_url, rodape, habilitada";
  const resultado = acesso === "somente-previa" ? { data: null, error: null } : await consultar(`${campos}, fundo_modelo, textura_modelo, layout_modelo, cor_destaque, cliente_opera`);
  const semColunasDoModelo = resultado.error?.code === "42703";
  const { data, error } = semColunasDoModelo ? await consultar(campos) : resultado;
  const somentePrevia = acesso === "somente-previa" || semColunasDoModelo;

  if (error) {
    return <p role="alert" className="text-sm text-destructive">Não foi possível carregar a configuração. Atualize a página para tentar de novo.</p>;
  }

  const { logo, icone, cor, cores } = await identidadeDaAssinatura(supabase, agencia, cliente.id);
  const [imagens, { pessoa }, imagemLogo, imagemIcone, fila] = await Promise.all([
    assinarCaminhos([logo?.caminho, icone?.caminho]),
    obterSessao(),
    baixarDoKit(supabase, logo?.caminho),
    baixarDoKit(supabase, icone?.caminho),
    carregarFila(supabase, agencia, cliente.id),
  ]);
  const fonte = imagemLogo ?? imagemIcone;
  const [coresDaImagem, texturas] = await Promise.allSettled([
    fonte ? coresDaImagemDaAssinatura(fonte) : Promise.resolve([]),
    imagemIcone ? texturasDaAssinatura(imagemIcone, cor) : Promise.resolve(null),
  ]);
  const arte = texturas.status === "fulfilled" ? texturas.value : null;
  const coresDoLogo = coresDaImagem.status === "fulfilled" ? coresDaImagem.value : [];
  return (
    <FormularioAssinatura
      key={cliente.id}
      empresa={cliente.nome}
      redes={cliente.redes ?? {}}
      kit={{
        logo: logo ? imagens.get(logo.caminho) : null,
        icone: icone ? imagens.get(icone.caminho) : null,
        cor, variante: logo?.rotulo,
      }}
      ativa={cliente.status === "ativo"}
      habilitada={data?.habilitada ?? false}
      clienteOpera={data?.cliente_opera ?? false}
      somentePrevia={somentePrevia}
      modelos={modelosDaAssinatura(cores, coresDoLogo, data?.fundo_modelo)}
      destaques={destaquesDaAssinatura(cores, coresDoLogo, cor, data?.cor_destaque)}
      layoutSalvo={layoutDaAssinatura(data?.layout_modelo)}
      destaqueSalvo={data?.cor_destaque ?? ""}
      fundoSalvo={data?.fundo_modelo ?? "#ffffff"}
      texturaSalva={data?.textura_modelo === "contorno" || data?.textura_modelo === "padrao" ? data.textura_modelo : "nenhuma"}
      texturas={arte ? {
        contorno: `data:image/png;base64,${arte.contorno.toString("base64")}`,
        padrao: `data:image/png;base64,${arte.padrao.toString("base64")}`,
      } : null}
      texturaIndisponivel={Boolean(icone && !arte)}
      inicial={{
        site: cliente.site ?? "",
        logo_url: data?.logo_url ?? "",
        localizacao: cliente.localizacao ?? "",
        rodape: data?.rodape ?? "",
      }}
      perfil={{ nome: pessoa.nome === pessoa.email ? "" : pessoa.nome, email: pessoa.email }}
      fila={fila}
      publicar={publicarAssinatura.bind(null, cliente.id)}
      retirar={retirarAssinatura.bind(null, cliente.id)}
      acao={salvarAssinatura.bind(null, cliente.id)}
    />
  );
}
