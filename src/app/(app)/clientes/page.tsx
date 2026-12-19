import { clienteEmFoco } from "@/lib/cliente-foco";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import { STATUS_CLIENTE, type StatusCliente } from "@/lib/clientes";
import { cn } from "@/lib/utils";
import { criarCliente } from "./actions";
import { carregarEquipe } from "./dados";

export const metadata: Metadata = { title: "Clientes" };

const COR_STATUS: Record<StatusCliente, string> = {
  prospect: "bg-blue-50 text-blue-700",
  ativo: "bg-accent text-accent-foreground",
  pausado: "bg-amber-50 text-amber-800",
  encerrado: "bg-muted text-muted-foreground",
};

export default async function ClientesPage() {
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe") notFound();
  const agencia = ativo.agencia.id;
  const podeEditar = temPermissao(ativo.cargo.permissoes, "clientes.editar");

  const supabase = await criarClienteServidor();
  const foco = await clienteEmFoco();
  const [{ data: clientes }, { data: contatos }, { data: acessos }, equipe] =
    await Promise.all([
      supabase
        .from("clientes")
        .select("id, nome, codigo, segmento, status, responsavel_id")
        .eq("agencia_id", agencia)
        .is("excluido_em", null)
        .match(foco ? { id: foco } : {})
        .order("nome"),
      supabase
        .from("contatos")
        .select("cliente_id")
        .eq("agencia_id", agencia)
        .is("excluido_em", null),
      supabase
        .from("acessos_cliente")
        .select("cliente_id")
        .eq("agencia_id", agencia)
        .is("excluido_em", null),
      carregarEquipe(agencia),
    ]);
  const contar = (lista: { cliente_id: string }[] | null, id: string) =>
    (lista ?? []).filter((x) => x.cliente_id === id).length;
  const nomeResp = (id: string | null) =>
    equipe.find((m) => m.membro_id === id)?.nome;
  const lista = clientes ?? [];

  return (
    <>
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground">
          {ativo.agencia.nome}
        </p>
        <h1 className="text-[26px] font-bold tracking-tight">Clientes</h1>
      </header>

      {podeEditar && (
        <section
          aria-labelledby="t-novo"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-novo" className="mb-3 text-base font-semibold">
            Novo cliente
          </h2>
          <FormAcao
            acao={criarCliente}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="flex min-w-56 flex-1 flex-col gap-1.5">
              <label htmlFor="novo-nome" className="text-sm font-medium">
                Nome
              </label>
              <Input
                id="novo-nome"
                name="nome"
                required
                placeholder="Ex.: Nome da empresa"
              />
            </div>
            <div className="flex w-28 flex-col gap-1.5">
              <label htmlFor="novo-codigo" className="text-sm font-medium">
                Código
              </label>
              <Input
                id="novo-codigo"
                name="codigo"
                placeholder="AGS"
                maxLength={20}
              />
            </div>
            <div className="flex w-48 flex-col gap-1.5">
              <label htmlFor="novo-segmento" className="text-sm font-medium">
                Segmento
              </label>
              <Input
                id="novo-segmento"
                name="segmento"
                placeholder="Segmento (ex.: saúde, imobiliário…)"
              />
            </div>
            <div className="flex w-52 flex-col gap-1.5">
              <label htmlFor="novo-resp" className="text-sm font-medium">
                Atendimento
              </label>
              <select
                id="novo-resp"
                name="responsavel_id"
                defaultValue=""
                className={seletor}
              >
                <option value="">Sem responsável</option>
                {equipe.map((m) => (
                  <option key={m.membro_id} value={m.membro_id}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </div>
            <BotaoEnviar tamanho="default">Criar cliente</BotaoEnviar>
          </FormAcao>
        </section>
      )}

      <section
        aria-label="Lista de clientes"
        className="overflow-hidden rounded-xl border bg-card"
      >
        {lista.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted-foreground">
            Nenhum cliente ainda.
            {podeEditar ? " Cadastre o primeiro acima." : ""}
          </p>
        ) : (
          <ul>
            {lista.map((c) => (
              <li key={c.id} className="border-b last:border-0">
                <Link
                  href={`/clientes/${c.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-muted/50"
                >
                  <div className="min-w-0 flex-1 basis-56">
                    <div className="font-medium">
                      {c.nome}
                      {c.codigo && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {c.codigo}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {[
                        c.segmento,
                        nomeResp(c.responsavel_id) &&
                          `Atendimento: ${nomeResp(c.responsavel_id)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ") || "Sem segmento"}
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {contar(contatos, c.id)} contatos · {contar(acessos, c.id)}{" "}
                    no portal
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-xs font-medium",
                      COR_STATUS[c.status as StatusCliente],
                    )}
                  >
                    {STATUS_CLIENTE[c.status as StatusCliente]}
                  </span>
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
