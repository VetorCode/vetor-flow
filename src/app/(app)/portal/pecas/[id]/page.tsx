import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { GradeMiniaturas } from "@/components/visualizador";
import { tipoDeArquivo } from "@/lib/arquivos";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { dataBr } from "@/lib/contratos";
import { COR_STATUS_PECA, STATUS_PECA, type StatusPeca } from "@/lib/pedidos";
import { COR_ESTADO_VERSAO, ESTADO_VERSAO, tamanhoLegivel, textoRodadas, type EstadoVersao } from "@/lib/versoes";
import { cn } from "@/lib/utils";
import { DecidirVersao } from "../../../pedidos/decidir-versao";

export const metadata: Metadata = { title: "Peça" };

type Versao = {
  id: string;
  numero: number;
  nome: string;
  tamanho: number | null;
  observacao: string | null;
  estado: EstadoVersao;
  comentario_decisao: string | null;
  decidida_pela_equipe: boolean;
  criado_em: string;
  caminho: string;
  tipo_mime: string | null;
};

/** Peça no portal: versões enviadas ao cliente, com aprovação ou pedido de ajuste. */
export default async function PecaDoPortal({ params }: PageProps<"/portal/pecas/[id]">) {
  const { id } = await params;
  const { ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "cliente" || !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const supabase = await criarClienteServidor();
  const { data: peca } = await supabase
    .from("pecas")
    .select("id, pedido_id, cliente_id, titulo, plataforma, data_publicacao, status, rodadas_ajuste_usadas")
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!peca) notFound();

  const [{ data: pedido }, { data: versoesBd }, { data: acesso }, { data: cliente }] = await Promise.all([
    supabase.from("pedidos").select("id, numero, titulo, objetivo").eq("id", peca.pedido_id).maybeSingle(),
    supabase
      .from("versoes")
      .select("id, numero, nome, tamanho, observacao, estado, comentario_decisao, decidida_pela_equipe, criado_em, caminho, tipo_mime")
      .eq("peca_id", id)
      .is("excluido_em", null)
      .order("numero", { ascending: false }),
    supabase.from("acessos_cliente").select("pode_aprovar").eq("cliente_id", peca.cliente_id).is("excluido_em", null).maybeSingle(),
    supabase.from("clientes").select("rodadas_ajuste").eq("id", peca.cliente_id).maybeSingle(),
  ]);
  const versoes = (versoesBd ?? []) as Versao[];
  const urls = await assinarCaminhos(versoes.filter((v) => tipoDeArquivo(v.tipo_mime, v.nome) !== "outro").map((v) => v.caminho));
  const podeAprovar = acesso?.pode_aprovar === true;
  const rodadas = textoRodadas(peca.rodadas_ajuste_usadas as number, (cliente?.rodadas_ajuste as number | undefined) ?? 2);
  const status = peca.status as StatusPeca;

  return (
    <>
      <Link href="/" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Início
      </Link>

      <header className="-mt-2 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">{peca.titulo}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[pedido && `Pedido #${pedido.numero} · ${pedido.titulo}`, peca.plataforma, peca.data_publicacao && `publica em ${dataBr(peca.data_publicacao as string)}`]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {rodadas && <p className="mt-1 text-xs text-muted-foreground">{rodadas}</p>}
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", COR_STATUS_PECA[status])}>{STATUS_PECA[status]}</span>
      </header>

      {versoes.length === 0 ? (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">Ainda não há versão para você ver.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {versoes.map((v) => (
            <li key={v.id} className="rounded-xl border bg-card px-5 py-4 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-base font-semibold">V{v.numero}</span>
                <span className="min-w-0 truncate font-medium">{v.nome}</span>
                <span className="text-xs text-muted-foreground">
                  {[tamanhoLegivel(v.tamanho), dataBr(v.criado_em.slice(0, 10))].filter(Boolean).join(" · ")}
                </span>
                <span className={cn("ml-auto rounded-full px-2.5 py-0.5 text-xs font-medium", COR_ESTADO_VERSAO[v.estado])}>
                  {v.estado === "enviada" ? "Aguardando você" : ESTADO_VERSAO[v.estado]}
                </span>
              </div>
              <GradeMiniaturas
                className={v.estado === "enviada" ? "mt-3" : "mt-3 max-w-[14rem] sm:grid-cols-1"}
                grande={v.estado === "enviada"}
                itens={[
                  {
                    id: v.id,
                    nome: v.nome,
                    url: urls.get(v.caminho) ?? null,
                    baixar: `/pedidos/${peca.pedido_id}/versoes/${v.id}`,
                    tipo: tipoDeArquivo(v.tipo_mime, v.nome),
                    detalhe: [tamanhoLegivel(v.tamanho), dataBr(v.criado_em.slice(0, 10))].filter(Boolean).join(" · "),
                  },
                ]}
              />
              {v.observacao && <p className="mt-2 text-muted-foreground">{v.observacao}</p>}
              {v.comentario_decisao && (
                <p className="mt-2 rounded-md bg-muted px-3 py-2 text-xs">
                  <strong>{v.decidida_pela_equipe ? "Registrado pela agência:" : "Seu comentário:"}</strong> {v.comentario_decisao}
                </p>
              )}
              {v.estado === "enviada" &&
                (podeAprovar ? (
                  <div className="mt-3 border-t pt-3">
                    <DecidirVersao comoCliente pedidoId={peca.pedido_id as string} versaoId={v.id} rotulo={`V${v.numero} de ${peca.titulo}`} />
                  </div>
                ) : (
                  <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
                    Você pode ver esta versão, mas quem aprova pela sua empresa é outra pessoa. Se precisar, peça à agência para ajustar o seu acesso.
                  </p>
                ))}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
