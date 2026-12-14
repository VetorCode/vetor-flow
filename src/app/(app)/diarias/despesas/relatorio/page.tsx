/* eslint-disable @next/next/no-img-element -- links assinados do Storage; o otimizador do Next não se aplica */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin } from "lucide-react";
import { dataBr, dinheiro } from "@/lib/contratos";
import {
  ROTULO_CATEGORIA_DESPESA,
  mesValido,
  somarDespesas,
} from "@/lib/diarias";
import { linkDoMapa } from "@/lib/exif-gps";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { carregarDespesas } from "../dados";
import { BotaoImprimir } from "./botao-imprimir";

export const metadata: Metadata = { title: "Relatório de despesas" };

const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const uuid = (v: string | undefined) =>
  v && /^[0-9a-f-]{36}$/i.test(v) ? v : null;

const FOTOS = [
  ["painel_antes", "Painel do carro, antes"],
  ["painel_depois", "Painel do carro, depois"],
  ["comprovante", "Nota ou comprovante"],
  ["foto_adicional", "Foto adicional"],
] as const;

/** Relatório de despesas para reembolso e prestação de contas: por diária ou por mês, com as fotos. */
export default async function RelatorioDespesasPage({
  searchParams,
}: PageProps<"/diarias/despesas/relatorio">) {
  const sp = await searchParams;
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "contratos.ver")
  )
    notFound();

  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const mes = mesValido(um(sp.mes), hoje);
  const cliente = uuid(um(sp.cliente));
  const diariaId = uuid(um(sp.diaria));
  const { diarias, linhas } = await carregarDespesas(mes, cliente, diariaId);
  if (diariaId && diarias.length === 0) notFound();

  const urlsMapa = await assinarCaminhos(
    linhas.flatMap((l) => [
      l.comprovante,
      l.painel_antes,
      l.painel_depois,
      l.foto_adicional,
    ]),
  );
  const total = somarDespesas(linhas);
  const grupos = diarias
    .map((d) => ({ d, itens: linhas.filter((l) => l.diaria_id === d.id) }))
    .filter((g) => g.itens.length > 0);
  const comFotos = linhas.filter(
    (l) =>
      l.comprovante || l.painel_antes || l.painel_depois || l.foto_adicional,
  );
  const clienteDe = (d: (typeof diarias)[number]) =>
    (Array.isArray(d.clientes) ? d.clientes[0]?.nome : d.clientes?.nome) ??
    "Cliente";
  const periodo = diariaId
    ? `Diária de ${dataBr(diarias[0].data)}`
    : `Mês ${mes.split("-").reverse().join("/")}`;
  const voltar = diariaId
    ? "/diarias"
    : `/diarias/despesas?mes=${mes}${cliente ? `&cliente=${cliente}` : ""}`;

  return (
    <div className="relatorio-impressao flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link
          href={voltar}
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" /> Voltar
        </Link>
        <div className="flex-1" />
        <BotaoImprimir />
      </div>

      <header className="border-b pb-4">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {ativo.agencia.nome}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">
          Relatório de despesas das diárias
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {periodo} · emitido em {dataBr(hoje)}
        </p>
      </header>

      <section className="grid grid-cols-3 gap-4 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">Diárias</p>
          <p className="text-lg font-semibold">{grupos.length}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Lançamentos</p>
          <p className="text-lg font-semibold">{linhas.length}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">Total para reembolso</p>
          <p className="text-lg font-semibold">{dinheiro(total)}</p>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <h2 className="text-base font-semibold">Lançamentos</h2>
        {grupos.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma despesa lançada neste período.
          </p>
        ) : (
          grupos.map(({ d, itens }) => (
            <div key={d.id} className="relatorio-bloco">
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-primary uppercase">
                {dataBr(d.data)} · {clienteDe(d)} · {d.local}
              </p>
              <table className="w-full text-sm">
                <thead className="border-b text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Categoria</th>
                    <th className="py-1.5 pr-3 font-medium">Descrição</th>
                    <th className="py-1.5 text-right font-medium">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {itens.map((l) => (
                    <tr key={l.id} className="border-b last:border-0">
                      <td className="py-1.5 pr-3">
                        {ROTULO_CATEGORIA_DESPESA[l.categoria]}
                      </td>
                      <td className="py-1.5 pr-3">{l.descricao}</td>
                      <td className="py-1.5 text-right whitespace-nowrap">
                        {dinheiro(l.valor)}
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td
                      colSpan={2}
                      className="pt-2 text-xs font-semibold uppercase"
                    >
                      Total da diária
                    </td>
                    <td className="pt-2 text-right font-semibold">
                      {dinheiro(somarDespesas(itens))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))
        )}
        {grupos.length > 1 && (
          <div className="relatorio-bloco flex justify-between rounded-md bg-muted px-3 py-2 text-sm font-semibold">
            <span className="uppercase">Total geral para reembolso</span>
            <span>{dinheiro(total)}</span>
          </div>
        )}
      </section>

      {comFotos.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">
            Comprovantes e registros fotográficos
          </h2>
          {comFotos.map((l) => {
            const d = diarias.find((x) => x.id === l.diaria_id);
            return (
              <div key={l.id} className="relatorio-bloco">
                <p className="mb-1.5 text-xs font-semibold tracking-wide text-primary uppercase">
                  {d ? dataBr(d.data) : ""} ·{" "}
                  {ROTULO_CATEGORIA_DESPESA[l.categoria]} · {l.descricao} ·{" "}
                  {dinheiro(l.valor)}
                </p>
                <div className="flex flex-wrap gap-3">
                  {FOTOS.map(([campo, rotulo]) => {
                    const caminho = l[campo];
                    const url = caminho ? urlsMapa.get(caminho) : null;
                    return url ? (
                      <figure key={campo} className="m-0">
                        <img
                          src={url}
                          alt={rotulo}
                          className="h-40 w-56 rounded border object-cover"
                        />
                        <figcaption className="mt-1 text-xs text-muted-foreground">
                          {rotulo}
                        </figcaption>
                      </figure>
                    ) : null;
                  })}
                </div>
                {l.latitude != null && l.longitude != null && (
                  <a
                    href={linkDoMapa({
                      latitude: l.latitude,
                      longitude: l.longitude,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs text-green-700 underline"
                  >
                    <MapPin className="size-3.5" /> Local da foto do painel:{" "}
                    {l.latitude}, {l.longitude}
                  </a>
                )}
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
