import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { STATUS_CLIENTE } from "@/lib/clientes";
import { carregarCliente } from "../dados";
import { AbasCliente } from "./abas";
import { podeConfigurarAssinatura } from "./assinaturas/acesso";

export default async function FichaClienteLayout({
  children,
  params,
}: LayoutProps<"/clientes/[id]">) {
  const { id } = await params;
  const { cliente, podeEditar, podeVerHistorico, podeVerContratos } =
    await carregarCliente(id);

  return (
    <>
      <Link
        href="/clientes"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Clientes
      </Link>
      <header className="-mt-2">
        <h1 className="text-[26px] font-bold tracking-tight">
          {cliente.nome}
          {cliente.codigo && (
            <span className="ml-3 align-middle text-sm font-medium text-muted-foreground">
              {cliente.codigo}
            </span>
          )}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {[STATUS_CLIENTE[cliente.status], cliente.segmento]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>
      <AbasCliente
        id={cliente.id}
        historico={podeVerHistorico}
        contratos={podeVerContratos}
        assinaturas={podeEditar && await podeConfigurarAssinatura(id)}
      />
      <div className="flex flex-col gap-6">{children}</div>
    </>
  );
}
