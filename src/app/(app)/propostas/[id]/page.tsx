import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { ApresentacaoProposta } from "@/components/apresentacao-proposta";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dataBr } from "@/lib/contratos";
import {
  COR_STATUS_PROPOSTA,
  ROTULO_SITUACAO,
  situacaoDaProposta,
} from "@/lib/propostas";
import { cn } from "@/lib/utils";
import { CopiarLink, Duplicar, SeletorStatus } from "../acoes-lista";
import { carregarProposta } from "../dados";
import {
  decidirProposta,
  excluirProposta,
  gerarContratoDaProposta,
} from "../actions";
import { BotaoImprimir } from "./botao-imprimir";

export const metadata: Metadata = { title: "Proposta" };

export default function PropostaPage({ params }: PageProps<"/propostas/[id]">) {
  return (
    <Suspense
      fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
    >
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const {
    ativo,
    proposta: p,
    itens,
    destinatario,
    leads,
  } = await carregarProposta(id);
  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const sit = situacaoDaProposta(p.status, p.validade_ate, hoje);
  const decidida = p.status === "aprovada" || p.status === "recusada";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 print:hidden">
        <Link
          href="/propostas"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
        >
          <ArrowLeft className="size-4" /> Propostas
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "rounded-full px-2.5 py-0.5 text-xs font-semibold",
              COR_STATUS_PROPOSTA[sit],
            )}
          >
            {ROTULO_SITUACAO[sit]}
          </span>
          <SeletorStatus id={p.id} status={p.status} />
          {p.status !== "rascunho" && <CopiarLink slug={p.slug} />}
          {!decidida && (
            <Link
              href={`/propostas/${p.id}/editar`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Editar
            </Link>
          )}
          <Duplicar id={p.id} />
          <BotaoImprimir />
        </div>
        {p.status === "rascunho" && (
          <p className="text-xs text-muted-foreground">
            O link público só abre depois que a proposta sair de rascunho.
          </p>
        )}

        {p.lead_id && leads.find((l) => l.id === p.lead_id) && (
          <p className="text-sm text-muted-foreground">
            Lead no CRM:{" "}
            <Link
              href={`/leads/${p.lead_id}`}
              className="font-semibold underline"
            >
              {leads.find((l) => l.id === p.lead_id)?.rotulo}
            </Link>
          </p>
        )}

        {p.status === "aprovada" && (
          <Card className="gap-1 border-green-200 bg-green-50 p-4 text-sm">
            <p className="font-semibold text-green-900">
              Aprovada em {dataBr((p.decidida_em ?? "").slice(0, 10))}.
            </p>
            {p.contrato_id ? (
              <p>
                O cliente foi criado e o contrato está em rascunho.{" "}
                {p.cliente_id && (
                  <Link
                    href={`/clientes/${p.cliente_id}/contratos`}
                    className="font-semibold underline"
                  >
                    Abrir contratos do cliente
                  </Link>
                )}
              </p>
            ) : (
              <FormAcao
                acao={gerarContratoDaProposta}
                className="flex flex-wrap items-end gap-2"
              >
                <input type="hidden" name="id" value={p.id} />
                <p className="w-full">
                  Esta proposta ainda não tem contrato. Crie o cliente e o
                  contrato em rascunho a partir dela.
                </p>
                <label className="flex flex-col gap-1 text-xs">
                  Início do contrato
                  <Input
                    type="date"
                    name="vigencia_inicio"
                    defaultValue={hoje}
                    className="h-8 w-40"
                  />
                </label>
                <Button type="submit" size="sm">
                  Criar cliente e contrato
                </Button>
              </FormAcao>
            )}
          </Card>
        )}
        {p.status === "recusada" && (
          <Card className="gap-1 border-red-200 bg-red-50 p-4 text-sm">
            <p className="font-semibold text-red-900">
              Recusada em {dataBr((p.decidida_em ?? "").slice(0, 10))}.
            </p>
            {p.motivo_recusa && <p>Motivo: {p.motivo_recusa}</p>}
            <p className="text-xs">Para retomar, use “Reabrir como…” acima.</p>
          </Card>
        )}

        {!decidida && (
          <Card className="gap-3 p-4">
            <h2 className="text-sm font-semibold">Decisão do cliente</h2>
            <FormAcao
              acao={decidirProposta}
              className="flex flex-wrap items-end gap-2"
            >
              <input type="hidden" name="id" value={p.id} />
              <label className="flex flex-col gap-1 text-xs">
                Início do contrato (se aprovada)
                <Input
                  type="date"
                  name="vigencia_inicio"
                  defaultValue={hoje}
                  className="h-8 w-40"
                />
              </label>
              <Button type="submit" name="decisao" value="aprovada" size="sm">
                Aprovar e criar cliente e contrato
              </Button>
              <label className="flex flex-col gap-1 text-xs">
                Motivo (se recusada)
                <Input name="motivo" maxLength={1000} className="h-8 w-56" />
              </label>
              <Button
                type="submit"
                name="decisao"
                value="recusada"
                size="sm"
                variant="outline"
              >
                Recusar
              </Button>
            </FormAcao>
          </Card>
        )}

        {(p.status !== "aprovada" || ativo?.cargo.chave === "dono") && (
          <FormAcao
            acao={excluirProposta}
            className="flex flex-wrap items-center"
          >
            <input type="hidden" name="id" value={p.id} />
            <BotaoEnviar variante="ghost">Excluir proposta</BotaoEnviar>
            {p.status === "aprovada" && (
              <span className="text-xs text-muted-foreground">
                Só o dono exclui proposta aprovada. O cliente e o contrato
                criados por ela continuam no sistema.
              </span>
            )}
          </FormAcao>
        )}
      </div>

      <div className="relatorio-impressao mx-auto w-full max-w-3xl">
        <ApresentacaoProposta
          d={{
            numero: p.numero,
            titulo: p.titulo,
            destinatario,
            agencia: ativo.agencia.nome,
            introducao: p.introducao,
            condicoes: p.condicoes,
            pagamento: p.pagamento,
            validade_ate: p.validade_ate,
            itens,
          }}
        />
      </div>
    </div>
  );
}
