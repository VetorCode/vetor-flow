import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { carregarResponsaveis, exigirAcessoComercial } from "../dados";
import { FormLead } from "../form-lead";

export const metadata: Metadata = { title: "Novo lead" };

export default function NovoLeadPage() {
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/leads"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <h1 className="text-[26px] font-bold tracking-tight">Novo lead</h1>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const { ativo, supabase } = await exigirAcessoComercial();
  const responsaveis = await carregarResponsaveis(supabase, ativo.agencia.id);
  return (
    <Card className="gap-3">
      <FormLead responsaveis={responsaveis} />
    </Card>
  );
}
