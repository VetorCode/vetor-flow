import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { camposInstitucionais } from "@/lib/assinatura-email";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente } from "../../dados";
import { salvarAssinatura } from "./actions";
import { podeConfigurarAssinatura } from "./acesso";
import { FormularioAssinatura } from "./formulario";

export const metadata: Metadata = { title: "Assinaturas da empresa" };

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
  if (!podeEditar || !await podeConfigurarAssinatura(cliente.id)) notFound();

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("assinaturas_email")
    .select("site, logo_url, localizacao, rodape, habilitada")
    .eq("agencia_id", agencia)
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .maybeSingle();

  if (error) {
    return <p role="alert" className="text-sm text-destructive">Não foi possível carregar a configuração. Atualize a página para tentar de novo.</p>;
  }

  const sugestao = camposInstitucionais.safeParse({
    site: cliente.site ?? "", logo_url: "", localizacao: "", rodape: "",
  });
  return (
    <FormularioAssinatura
      key={cliente.id}
      empresa={cliente.nome}
      redes={cliente.redes ?? {}}
      ativa={cliente.status === "ativo"}
      habilitada={data?.habilitada ?? false}
      inicial={data ?? sugestao.data ?? { site: "", logo_url: "", localizacao: "", rodape: "" }}
      acao={salvarAssinatura.bind(null, cliente.id)}
    />
  );
}
