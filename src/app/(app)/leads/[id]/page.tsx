import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { buttonVariants } from "@/components/ui/button-variants";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ETAPAS_LEAD,
  ROTULO_ETAPA_LEAD,
  ROTULO_TIPO_CONTATO,
  TIPOS_CONTATO,
  type TipoContato,
} from "@/lib/leads";
import {
  adicionarPessoaLead,
  excluirLead,
  mudarEtapaLead,
  registrarContatoLead,
  removerPessoaLead,
} from "../actions";
import {
  COLUNAS_LEAD,
  carregarResponsaveis,
  carregarValoresDosLeads,
  valorDoLead,
  exigirAcessoComercial,
  type LeadLinha,
} from "../dados";
import { FormLead } from "../form-lead";

export const metadata: Metadata = { title: "Lead" };

const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";

export default function LeadPage({ params }: PageProps<"/leads/[id]">) {
  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/leads"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Leads
      </Link>
      <Suspense
        fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}
      >
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { ativo, supabase } = await exigirAcessoComercial();
  const [
    { data },
    { data: contatos },
    { data: props },
    responsaveis,
    { data: pessoas },
    valores,
  ] = await Promise.all([
    supabase
      .from("leads")
      .select(COLUNAS_LEAD)
      .eq("agencia_id", ativo.agencia.id)
      .eq("id", id)
      .is("excluido_em", null)
      .maybeSingle(),
    supabase
      .from("lead_contatos")
      .select("id, tipo, resumo, feito_em")
      .eq("agencia_id", ativo.agencia.id)
      .eq("lead_id", id)
      .is("excluido_em", null)
      .order("feito_em", { ascending: false }),
    supabase
      .from("propostas")
      .select("id, numero, titulo, status")
      .eq("agencia_id", ativo.agencia.id)
      .eq("lead_id", id)
      .is("excluido_em", null)
      .order("numero"),
    carregarResponsaveis(supabase, ativo.agencia.id),
    supabase
      .from("lead_pessoas")
      .select("id, nome, cargo, email, telefone")
      .eq("agencia_id", ativo.agencia.id)
      .eq("lead_id", id)
      .is("excluido_em", null)
      .order("criado_em"),
    carregarValoresDosLeads(supabase, ativo.agencia.id),
  ]);
  if (!data) notFound();
  const lead = data as unknown as LeadLinha;
  const encerrado = lead.etapa === "ganho" || lead.etapa === "perdido";

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">
            {lead.empresa}
          </h1>
          <p className="text-sm text-muted-foreground">
            {ROTULO_ETAPA_LEAD[lead.etapa as keyof typeof ROTULO_ETAPA_LEAD]}
            {lead.motivo_perda && ` · ${lead.motivo_perda}`}
          </p>
          {valorDoLead(lead, valores) != null && (
            <p className="text-sm tabular-nums">
              <strong>{dinheiro(valorDoLead(lead, valores) as number)}</strong>
              <span className="text-muted-foreground">
                {(valores.get(lead.id)?.total ?? 0) > 0
                  ? ` · soma de ${valores.get(lead.id)?.propostas} proposta${valores.get(lead.id)?.propostas === 1 ? "" : "s"} ligada${valores.get(lead.id)?.propostas === 1 ? "" : "s"}`
                  : " · valor estimado"}
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!encerrado && (
            <Link
              href={`/propostas/nova?lead=${lead.id}`}
              className={buttonVariants({ size: "sm" })}
            >
              Criar proposta
            </Link>
          )}
          {!encerrado && (
            <Link
              href={`/reunioes?lead=${lead.id}`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Agendar reunião
            </Link>
          )}
          {lead.cliente_id && (
            <Link
              href={`/clientes/${lead.cliente_id}`}
              className={buttonVariants({ size: "sm", variant: "outline" })}
            >
              Ver cliente
            </Link>
          )}
        </div>
      </header>

      {lead.etapa !== "ganho" && (
        <Card className="gap-3">
          <h2 className="text-base font-bold">Etapa do funil</h2>
          <FormAcao
            acao={mudarEtapaLead}
            mostrarOk
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="id" value={lead.id} />
            <select
              name="etapa"
              className={seletor}
              defaultValue={lead.etapa}
              aria-label="Etapa"
            >
              {ETAPAS_LEAD.map((e) => (
                <option key={e} value={e}>
                  {ROTULO_ETAPA_LEAD[e]}
                </option>
              ))}
            </select>
            <Input
              name="motivo"
              placeholder="Motivo (obrigatório se perdido)"
              maxLength={300}
              className="w-64"
              aria-label="Motivo da perda"
            />
            <BotaoEnviar>Mudar etapa</BotaoEnviar>
          </FormAcao>
          <p className="text-xs text-muted-foreground">
            Ao marcar como ganho sem proposta, o lead vira cliente. Com
            proposta, o lead vira ganho sozinho quando ela é aprovada.
          </p>
        </Card>
      )}

      {(props ?? []).length > 0 && (
        <Card className="gap-2">
          <h2 className="text-base font-bold">Propostas deste lead</h2>
          <ul className="text-sm">
            {(props ?? []).map((p) => (
              <li key={p.id as string}>
                <Link
                  href={`/propostas/${p.id as string}`}
                  className="text-primary hover:underline"
                >
                  #{p.numero as number} · {p.titulo as string}
                </Link>{" "}
                <span className="text-muted-foreground">
                  ({p.status as string})
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="gap-3">
        <h2 className="text-base font-bold">Pessoas de contato</h2>
        {(pessoas ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nenhuma pessoa cadastrada além do contato principal.
          </p>
        )}
        {(pessoas ?? []).map((p) => (
          <div
            key={p.id as string}
            className="flex flex-wrap items-center justify-between gap-2 text-sm"
          >
            <span>
              <strong>{p.nome as string}</strong>
              {p.cargo ? ` · ${p.cargo as string}` : ""}
              {p.email ? ` · ${p.email as string}` : ""}
              {p.telefone ? ` · ${p.telefone as string}` : ""}
            </span>
            <FormAcao acao={removerPessoaLead} className="flex">
              <input type="hidden" name="id" value={p.id as string} />
              <input type="hidden" name="lead" value={lead.id} />
              <BotaoEnviar variante="ghost">Remover</BotaoEnviar>
            </FormAcao>
          </div>
        ))}
        <FormAcao
          acao={adicionarPessoaLead}
          limparAoSalvar
          mostrarOk
          className="grid gap-3 md:grid-cols-5"
        >
          <input type="hidden" name="id" value={lead.id} />
          <Input name="nome" placeholder="Nome" maxLength={120} required />
          <Input name="cargo" placeholder="Cargo" maxLength={80} />
          <Input
            name="email"
            type="email"
            placeholder="E-mail"
            maxLength={160}
          />
          <Input name="telefone" placeholder="Telefone" maxLength={30} />
          <BotaoEnviar>Adicionar</BotaoEnviar>
        </FormAcao>
      </Card>

      <Card className="gap-3">
        <h2 className="text-base font-bold">Registrar contato</h2>
        <FormAcao
          acao={registrarContatoLead}
          limparAoSalvar
          mostrarOk
          className="grid gap-3 md:grid-cols-2"
        >
          <input type="hidden" name="id" value={lead.id} />
          <label className="flex flex-col gap-1 text-sm font-medium">
            Como foi
            <select name="tipo" className={seletor} defaultValue="ligacao">
              {TIPOS_CONTATO.map((t) => (
                <option key={t} value={t}>
                  {ROTULO_TIPO_CONTATO[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium md:col-span-2">
            O que foi falado
            <Input name="resumo" maxLength={1000} required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Próxima ação combinada
            <Input name="proxima_acao" maxLength={200} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Quando
            <Input name="proxima_acao_em" type="date" className="w-44" />
          </label>
          <div className="md:col-span-2">
            <BotaoEnviar>Registrar contato</BotaoEnviar>
          </div>
        </FormAcao>
        <ul className="flex flex-col gap-2 border-t pt-3">
          {(contatos ?? []).length === 0 && (
            <li className="text-sm text-muted-foreground">
              Nenhum contato registrado ainda.
            </li>
          )}
          {(contatos ?? []).map((c) => (
            <li key={c.id as string} className="text-sm">
              <span className="font-medium">
                {ROTULO_TIPO_CONTATO[c.tipo as TipoContato]}
              </span>{" "}
              <span className="text-muted-foreground">
                · {dataBr((c.feito_em as string).slice(0, 10))}
              </span>
              <p>{c.resumo as string}</p>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="gap-3">
        <h2 className="text-base font-bold">Dados do lead</h2>
        <FormLead lead={lead} responsaveis={responsaveis} />
      </Card>

      {lead.etapa !== "ganho" && (
        <FormAcao acao={excluirLead}>
          <input type="hidden" name="id" value={lead.id} />
          <BotaoEnviar variante="outline">Excluir lead</BotaoEnviar>
        </FormAcao>
      )}
    </>
  );
}
