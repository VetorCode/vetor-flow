import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { assinaturaDoPortal } from "@/lib/assinatura-portal";
import { atualizarFotoDaAssinatura } from "./foto-actions";
import { GeradorAssinatura } from "./gerador";
import { AssinaturasOperadasPeloCliente } from "./operar";

export const metadata: Metadata = { title: "Assinatura de e-mail" };

export default function AssinaturaPortalPage() {
  return (
    <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Carregando assinatura…</p>}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const resultado = await assinaturaDoPortal();
  if (resultado.estado === "sem-acesso") notFound();
  if (resultado.estado !== "disponivel") {
    return (
      <section className="grid max-w-lg gap-2 rounded-xl border bg-card p-5">
        <h1 className="text-lg font-semibold">Assinatura de e-mail</h1>
        {resultado.estado === "erro" ? (
          <p role="alert">Não foi possível carregar a assinatura. Atualize a página para tentar de novo.</p>
        ) : (
          <p className="text-sm text-muted-foreground">A assinatura ainda não está disponível para {resultado.empresa}.</p>
        )}
        <Link href="/portal/painel" className="w-fit text-sm font-medium text-primary underline">Voltar ao painel</Link>
      </section>
    );
  }

  if (resultado.clienteOpera) {
    return (
      <AssinaturasOperadasPeloCliente
        empresa={resultado.empresa}
        redes={resultado.redes}
        site={resultado.marca.site}
        localizacao={resultado.marca.localizacao}
      />
    );
  }

  return (
    <GeradorAssinatura
      key={resultado.contexto}
      empresa={resultado.empresa.nome}
      marca={resultado.marca}
      kit={resultado.kit}
      redes={resultado.redes}
      nome={resultado.nome}
      email={resultado.email}
      atualizarFoto={resultado.fotoDisponivel ? atualizarFotoDaAssinatura.bind(null, resultado.contexto) : undefined}
    />
  );
}
