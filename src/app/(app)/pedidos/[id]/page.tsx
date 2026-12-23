import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { MenuTarefa } from "@/components/menu-tarefa";
import { GradeMiniaturas } from "@/components/visualizador";
import {} from "@/components/anotador-imagem";
import { BotaoVoltar } from "@/components/voltar";
import { ModalRota } from "@/components/modal-rota";
import { tipoDeArquivo, type ItemArquivo } from "@/lib/arquivos";
import { PaginasDaVersao, type ArquivoExtra } from "../paginas-da-versao";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import { seletor } from "@/lib/estilos";
import { dataBr } from "@/lib/contratos";
import {
  datasDoPedido,
  COMPLEXIDADE,
  COR_ESTADO_PEDIDO,
  COR_STATUS_PECA,
  ESTADO_PEDIDO,
  PRIORIDADE,
  ROTULO_FASE,
  STATUS_PECA,
  STATUS_TAREFA,
  TIPO_TAREFA,
  faseDoCliente,
  hojeIso,
  situacaoDoPrazo,
  type EstadoPedido,
  type StatusPeca,
  type StatusTarefa,
} from "@/lib/pedidos";
import {
  COR_ESTADO_VERSAO,
  ESTADO_VERSAO,
  tamanhoLegivel,
  textoRodadas,
  type EstadoVersao,
} from "@/lib/versoes";
import { faltaEntregar, type BriefingPeca, type Entrega } from "@/lib/entregas";
import { cn } from "@/lib/utils";
import {
  atribuirTarefa,
  excluirTarefa,
  definirPrazoTarefa,
  reatribuirTriagem,
  definirPrazoPedido,
  decidirProrrogacao,
  gerarTarefasDaPeca,
  cancelarPeca,
  cancelarPedido,
  concluirTarefa,
  descartarVersao,
  salvarPedido,
} from "../actions";
import { DecidirVersao } from "../decidir-versao";
import { LinkAprovacao } from "../link-aprovacao";
import { EnviarVersao } from "../enviar-versao";
import { Devolver } from "../devolver";
import { ReabrirPeca } from "../reabrir";
import { LegendaDaPeca } from "../legenda";
import { TipoPecaTag } from "@/components/tipo-peca-tag";
import {
  ordenarTipos,
  tipoPublica,
  type TipoDoFormato,
  type TipoPeca,
} from "@/lib/tipos-peca";
import { PreviaComoPostado } from "@/components/previa-como-postado";
import { PreviaDestacada } from "@/components/previa-destacada";
import { midiasDaVersao } from "@/lib/previa";
import { CamposPedido, type PedidoForm } from "../campos";
import { Triagem } from "./triagem";
import { PainelReferencias } from "../referencias";
import { Comentarios } from "../comentarios";
import { LinhaEtapas, type EtapaChip } from "../etapas";
import { areaDaEtapa, etapaAtualDe, etapaRevisadaPor } from "@/lib/etapas";
import type { Referencia } from "@/lib/referencias";
import { BriefingDaPeca } from "./briefing-peca";
import { Recolhivel } from "@/components/recolhivel";
import { AvisosDoCliente } from "@/components/avisos-do-cliente";
import { TemaDaPeca, type TemaOpcao } from "./tema-peca";
import { carregarMembrosEquipe } from "../../clientes/dados";

export const metadata: Metadata = { title: "Pedido" };

type Pedido = PedidoForm & {
  id: string;
  numero: number;
  cliente_id: string;
  contrato_id: string | null;
  estado: EstadoPedido;
  origem: string;
  triagem_responsavel_id: string | null;
  prazo_triagem: string | null;
  criado_em: string;
  prazo_sugerido: string | null;
  prazo_situacao: "aguardando" | "confirmado" | "alterado" | null;
  prazo_justificativa: string | null;
  tipos_solicitados: TipoPeca[];
  tipo_outro: string | null;
};
type Peca = {
  id: string;
  titulo: string;
  formato_id: string;
  tipo: TipoPeca;
  plataforma: string | null;
  legenda: string | null;
  data_publicacao: string | null;
  status: StatusPeca;
  excedente: boolean;
  rodadas_ajuste_usadas: number;
  tema_id: string | null;
  marca_id: string | null;
};
type Versao = {
  id: string;
  peca_id: string;
  numero: number;
  nome: string;
  tamanho: number | null;
  observacao: string | null;
  estado: EstadoVersao;
  comentario_decisao: string | null;
  decidida_pela_equipe: boolean;
  criado_em: string;
  tarefa_id: string | null;
  caminho: string;
  tipo_mime: string | null;
  criado_por: string | null;
};
type Tarefa = {
  id: string;
  peca_id: string;
  ordem: number;
  titulo: string;
  tipo: keyof typeof TIPO_TAREFA;
  pos_publicacao: boolean;
  entrega: Entrega;
  cargo_id: string | null;
  pessoa_id: string | null;
  prazo: string | null;
  status: StatusTarefa;
  motivo_devolucao: string | null;
  devolucoes: number;
};

/** Etapas em que o cliente participa (a mesma regra do banco): aprovação dele e briefing. */
const etapaDoCliente = (t: { tipo: string; titulo: string }) =>
  t.tipo === "aprovacao_cliente" || /briefing/i.test(t.titulo);

export default async function PedidoPage({
  params,
  searchParams,
}: PageProps<"/pedidos/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { pessoa, ativo } = await obterSessao();
  if (!ativo || ativo.cargo.tipo !== "equipe" || !/^[0-9a-f-]{36}$/i.test(id))
    notFound();
  const perms = ativo.cargo.permissoes;
  const podeTriar = temPermissao(perms, "pedidos.triar");
  const podeVerTemas = ativo.cargo.tipo === "equipe";
  const gestao = temPermissao(perms, "tarefas.concluir_qualquer");
  const gerencia = temPermissao(perms, "configuracoes.editar");

  const supabase = await criarClienteServidor();
  const { data: pedidoBd } = await supabase
    .from("pedidos")
    .select(
      "id, numero, cliente_id, contrato_id, titulo, briefing, objetivo, origem, prioridade, complexidade, mes_referencia, estado, prazo_prometido, prazo_sugerido, prazo_situacao, criado_em, prazo_justificativa, triagem_responsavel_id, prazo_triagem, tipos_solicitados, tipo_outro",
    )
    .eq("id", id)
    .is("excluido_em", null)
    .maybeSingle();
  if (!pedidoBd) notFound();
  const pedido = pedidoBd as Pedido;

  const [
    { data: cliente },
    { data: pecasBd },
    { data: formatos },
    { data: cargos },
  ] = await Promise.all([
    supabase
      .from("clientes")
      .select("id, nome")
      .eq("id", pedido.cliente_id)
      .single(),
    supabase
      .from("pecas")
      .select(
        "id, titulo, formato_id, tipo, plataforma, legenda, data_publicacao, status, excedente, rodadas_ajuste_usadas, tema_id, marca_id",
      )
      .eq("pedido_id", id)
      .is("excluido_em", null)
      .order("data_publicacao", { nullsFirst: false })
      .order("titulo"),
    supabase
      .from("formatos")
      .select("id, nome, servico_id, tipo_peca")
      .is("excluido_em", null)
      .order("ordem")
      .order("nome"),
    supabase
      .from("cargos")
      .select("id, nome, tipo, permissoes")
      .eq("agencia_id", ativo.agencia.id),
  ]);
  const pecas = (pecasBd ?? []) as Peca[];
  // todas as buscas que só dependem do pedido/peças começam juntas (antes cada uma esperava a anterior)
  const pecaIds = pecas.map((p) => p.id);
  const pTarefas = pecas.length
    ? Promise.resolve(
        supabase
          .from("tarefas")
          .select(
            "id, peca_id, ordem, titulo, tipo, pos_publicacao, entrega, cargo_id, pessoa_id, prazo, status, motivo_devolucao, devolucoes",
          )
          .in("peca_id", pecaIds)
          .order("ordem"),
      )
    : Promise.resolve({ data: [] });
  const pProrrogacoes = podeTriar
    ? Promise.resolve(
        supabase
          .from("prorrogacoes")
          .select("id, peca_id, tarefa_id, dias, nova_publicacao")
          .eq("pedido_id", id)
          .eq("estado", "pendente")
          .is("excluido_em", null),
      )
    : Promise.resolve({ data: [] });
  const pVersoes = pecas.length
    ? Promise.resolve(
        supabase
          .from("versoes")
          .select(
            "id, peca_id, tarefa_id, numero, nome, tamanho, observacao, estado, comentario_decisao, decidida_pela_equipe, criado_em, caminho, tipo_mime, criado_por",
          )
          .in("peca_id", pecaIds)
          .is("excluido_em", null)
          .order("numero", { ascending: false }),
      )
    : Promise.resolve({ data: [] });
  const pBriefings = pecas.length
    ? Promise.resolve(
        supabase
          .from("peca_briefings")
          .select(
            "peca_id, objetivo, publico, mensagem_principal, headline, texto_card, chamada_acao, referencias, observacoes, conteudo",
          )
          .in("peca_id", pecaIds)
          .is("excluido_em", null),
      )
    : Promise.resolve({ data: [] });
  const pRefs = Promise.resolve(
    supabase
      .from("referencias")
      .select(
        "id, pedido_id, peca_id, tipo, titulo, url, tamanho, caminho, tipo_mime, criado_em",
      )
      .eq("pedido_id", id)
      .is("excluido_em", null)
      .order("criado_em"),
  );
  const pComentarios = pecas.length
    ? Promise.resolve(
        supabase
          .from("comentarios")
          .select(
            "id, peca_id, tarefa_id, texto, criado_em, criado_por, visivel_cliente, autor_cliente, autor_nome",
          )
          .in("peca_id", pecaIds)
          .is("excluido_em", null)
          .order("criado_em", { ascending: false }),
      )
    : Promise.resolve({ data: [] });
  const pContatos = Promise.resolve(
    supabase
      .from("acessos_cliente")
      .select("pessoa_id, pode_comentar")
      .eq("cliente_id", pedido.cliente_id)
      .eq("pode_comentar", true)
      .is("excluido_em", null),
  );
  const pMarcas = Promise.resolve(
    supabase
      .from("marcas")
      .select("id, nome, cor")
      .eq("cliente_id", pedido.cliente_id)
      .is("excluido_em", null)
      .order("nome"),
  );
  const pContrato = pedido.contrato_id
    ? Promise.resolve(
        supabase
          .from("contratos")
          .select("id, titulo")
          .eq("id", pedido.contrato_id)
          .maybeSingle(),
      )
    : Promise.resolve({ data: null });
  const pEquipe = Promise.all([
    carregarMembrosEquipe(ativo.agencia.id),
    supabase
      .from("cliente_equipe")
      .select("pessoa_id")
      .eq("cliente_id", pedido.cliente_id)
      .is("excluido_em", null),
    supabase
      .from("clientes")
      .select("responsavel_id, rodadas_ajuste")
      .eq("id", pedido.cliente_id)
      .maybeSingle(),
  ]);
  const { data: tarefasBd } = await pTarefas;
  const tarefas = (tarefasBd ?? []) as Tarefa[];
  const { data: prorrogacoesBd } = await pProrrogacoes;
  const prorrogacoes = (
    (prorrogacoesBd ?? []) as {
      id: string;
      peca_id: string;
      tarefa_id: string;
      dias: number;
      nova_publicacao: string | null;
    }[]
  ).filter(
    (x) => tarefas.find((t) => t.id === x.tarefa_id)?.status === "em_andamento",
  );
  const { data: versoesBd } = await pVersoes;
  const versoes = (versoesBd ?? []) as Versao[];
  const { data: briefingsBd } = await pBriefings;
  const { data: refsBd } = await pRefs;
  const referencias = (refsBd ?? []) as Referencia[];
  const { data: comentariosBd } = await pComentarios;
  const comentarioIds = (comentariosBd ?? []).map((c) => c.id as string);
  const { data: anexosComBd } = comentarioIds.length
    ? await supabase
        .from("comentario_anexos")
        .select("id, comentario_id, nome, caminho")
        .in("comentario_id", comentarioIds)
        .is("excluido_em", null)
        .order("criado_em")
    : { data: [] };
  const urlsAnexosCom = await assinarCaminhos(
    (anexosComBd ?? []).map((a) => a.caminho as string),
  );
  const { data: contatosBd } = await pContatos;
  const { data: pessoasContatoBd } = (contatosBd ?? []).length
    ? await supabase
        .from("pessoas")
        .select("id, nome")
        .in(
          "id",
          (contatosBd ?? []).map((c) => c.pessoa_id as string),
        )
    : { data: [] };
  const contatosCliente = (pessoasContatoBd ?? []).map((p) => ({
    id: p.id as string,
    nome: p.nome as string,
    cliente: true,
  }));
  const { data: anotacoesBd } = versoes.length
    ? await supabase
        .from("anotacoes")
        .select(
          "id, versao_id, arquivo_id, x, y, texto, origem, criado_em, criado_por, resolvida_em",
        )
        .in(
          "versao_id",
          versoes.map((v) => v.id),
        )
        .is("excluido_em", null)
        .order("criado_em")
    : { data: [] };
  const { data: extrasBd } = versoes.length
    ? await supabase
        .from("versao_arquivos")
        .select("id, versao_id, ordem, nome, caminho, tamanho, tipo_mime")
        .in(
          "versao_id",
          versoes.map((v) => v.id),
        )
        .is("excluido_em", null)
        .order("ordem")
    : { data: [] };
  const extrasDeVersoes = (extrasBd ?? []) as ArquivoExtra[];
  // links assinados para as miniaturas (imagem, vídeo e PDF)
  const urls = await assinarCaminhos([
    ...extrasDeVersoes
      .filter((e) => tipoDeArquivo(e.tipo_mime, e.nome) !== "outro")
      .map((e) => e.caminho),
    ...versoes
      .filter((v) => tipoDeArquivo(v.tipo_mime, v.nome) !== "outro")
      .map((v) => v.caminho),
    ...referencias
      .filter(
        (r) =>
          r.tipo === "arquivo" &&
          tipoDeArquivo(r.tipo_mime, r.titulo) !== "outro",
      )
      .map((r) => r.caminho),
  ]);
  // ?peca=…&etapa=… abre o popup da tarefa (a peça); ?tarefa=… continua valendo
  const etapaPedida =
    typeof sp.etapa === "string"
      ? sp.etapa
      : typeof sp.tarefa === "string"
        ? sp.tarefa
        : undefined;
  const pecaPedida =
    typeof sp.peca === "string"
      ? sp.peca
      : tarefas.find((x) => x.id === etapaPedida)?.peca_id;
  const pecaAberta = pecas.find((p) => p.id === pecaPedida);
  let temasDoCliente: TemaOpcao[] = [];
  if (pecaAberta && podeVerTemas) {
    const { data: temasBd } = await supabase
      .from("temas_editoriais")
      .select("id, nome, frente, cor")
      .eq("cliente_id", pedido.cliente_id)
      .is("excluido_em", null)
      .order("frente")
      .order("ordem");
    temasDoCliente = (temasBd ?? []) as TemaOpcao[];
  }
  const briefingDe = new Map(
    (briefingsBd ?? []).map((b) => [b.peca_id as string, b as BriefingPeca]),
  );

  // contratos ativos e serviços/formatos, só para a triagem
  let candidatosTriagem: { pessoa_id: string; nome: string }[] = [];
  let contratos: { id: string; titulo: string }[] = [];
  let servicos: {
    id: string;
    nome: string;
    formatos: { id: string; nome: string; tipo_peca: TipoDoFormato }[];
  }[] = [];
  if (pedido.estado === "triagem" && podeTriar) {
    const { data: quemTria } = await supabase.rpc("candidatos_triagem", {
      p_pedido: pedido.id,
    });
    candidatosTriagem = (quemTria ?? []) as typeof candidatosTriagem;
    const [{ data: c }, { data: s }] = await Promise.all([
      supabase
        .from("contratos")
        .select("id, titulo")
        .eq("cliente_id", pedido.cliente_id)
        .eq("status", "ativo")
        .is("excluido_em", null)
        .order("titulo"),
      supabase
        .from("servicos")
        .select("id, nome")
        .is("excluido_em", null)
        .eq("ativo", true)
        .order("ordem")
        .order("nome"),
    ]);
    contratos = (c ?? []) as typeof contratos;
    servicos = (s ?? []).map((sv) => ({
      id: sv.id as string,
      nome: sv.nome as string,
      formatos: (formatos ?? [])
        .filter((f) => f.servico_id === sv.id)
        .map((f) => ({
          id: f.id as string,
          nome: f.nome as string,
          tipo_peca: f.tipo_peca as TipoDoFormato,
        })),
    }));
  }
  const { data: marcasBd } = await pMarcas;
  const marcas = (marcasBd ?? []) as {
    id: string;
    nome: string;
    cor: string | null;
  }[];
  const { data: contrato } = await pContrato;

  // quem pode receber tarefa deste cliente: equipe do cliente, responsável e quem vê todos os clientes
  const [membrosEquipe, { data: vinculos }, { data: clienteFicha }] =
    await pEquipe;
  const naEquipe = new Set((vinculos ?? []).map((v) => v.pessoa_id as string));
  let pessoaResponsavel: string | null = null;
  if (clienteFicha?.responsavel_id) {
    const { data: m } = await supabase
      .from("membros")
      .select("pessoa_id")
      .eq("id", clienteFicha.responsavel_id)
      .maybeSingle();
    pessoaResponsavel = (m?.pessoa_id as string) ?? null;
  }
  const equipe = membrosEquipe
    .filter(
      (m) =>
        m.ve_todos ||
        naEquipe.has(m.pessoa_id) ||
        m.pessoa_id === pessoaResponsavel,
    )
    .map((m) => ({
      id: m.pessoa_id,
      cargo_ids: m.cargo_ids,
      nome: m.nome,
      gestao:
        (cargos as { id: string; permissoes?: string[] }[] | null)
          ?.filter((c) => m.cargo_ids.includes(c.id))
          .some((c) => c.permissoes?.includes("tarefas.concluir_qualquer")) ??
        false,
    }));
  const nomeDe = (pessoaId: string) =>
    membrosEquipe.find((m) => m.pessoa_id === pessoaId)?.nome;

  const hoje = hojeIso();
  // a etapa só conclui quando entrega o que promete (o banco confere de novo)
  const faltaDaTarefa = (t: Tarefa) =>
    faltaEntregar(
      t.entrega,
      briefingDe.get(t.peca_id) ?? null,
      versoes.some((v) => v.tarefa_id === t.id && v.estado === "interna"),
    );
  const fase = faseDoCliente(
    pedido.estado,
    pecas.map((p) => p.status),
  );
  const aberto = pedido.estado === "triagem" || pedido.estado === "em_producao";

  const podeConcluir = (t: Tarefa) => {
    if (t.status !== "em_andamento") return false;
    // com versão aguardando, quem decide é o cliente (ou a gestão, na versão)
    if (
      t.tipo === "aprovacao_cliente" &&
      versoes.some((v) => v.peca_id === t.peca_id && v.estado === "enviada")
    )
      return false;
    if (gestao) return true;
    if (t.tipo === "aprovacao_cliente") return false;
    return t.pessoa_id
      ? t.pessoa_id === pessoa.id
      : t.cargo_id !== null && ativo.cargoIds.includes(t.cargo_id);
  };

  // quem escreve o briefing (atendimento ou gestão) e o conteúdo (cargo da etapa ou gestão)
  const aberta = (p: Peca) =>
    p.status !== "cancelada" &&
    p.status !== "concluida" &&
    pedido.estado === "em_producao";
  const editaBriefing = (p: Peca) =>
    aberta(p) &&
    (gestao ||
      podeTriar ||
      tarefas.some(
        (t) =>
          t.peca_id === p.id &&
          t.entrega === "briefing" &&
          t.cargo_id !== null &&
          ativo.cargoIds.includes(t.cargo_id),
      ));
  const editaConteudo = (p: Peca) =>
    aberta(p) &&
    (gestao ||
      tarefas.some(
        (t) =>
          t.peca_id === p.id &&
          t.entrega === "conteudo" &&
          t.cargo_id !== null &&
          ativo.cargoIds.includes(t.cargo_id),
      ));

  // O tema (linha editorial) é definido na triagem ou na etapa de conteúdo; depois que o conteúdo
  // (ou o arquivo) é concluído, deixa de aparecer para edição.
  const temaEditavel = (p: Peca) =>
    aberta(p) &&
    (podeTriar || editaConteudo(p)) &&
    !tarefas.some(
      (x) =>
        x.peca_id === p.id &&
        x.status === "concluida" &&
        (x.entrega === "conteudo" || x.entrega === "arquivo"),
    );

  const itemDaVersao = (v: Versao, descartavel: boolean): ItemArquivo => ({
    id: v.id,
    nome: v.nome,
    url: urls.get(v.caminho) ?? null,
    baixar: `/pedidos/${pedido.id}/versoes/${v.id}`,
    tipo: tipoDeArquivo(v.tipo_mime, v.nome),
    detalhe: [
      `V${v.numero}`,
      extrasDeVersoes.some((e) => e.versao_id === v.id)
        ? `${1 + extrasDeVersoes.filter((e) => e.versao_id === v.id).length} arquivos`
        : null,
      tamanhoLegivel(v.tamanho),
      dataBr(v.criado_em.slice(0, 10)),
    ]
      .filter(Boolean)
      .join(" · "),
    autor: (v.criado_por && nomeDe(v.criado_por)) || undefined,
    selo: {
      texto: ESTADO_VERSAO[v.estado],
      classe: COR_ESTADO_VERSAO[v.estado],
    },
    extra:
      descartavel && v.estado === "interna" ? (
        <FormAcao acao={descartarVersao}>
          <input type="hidden" name="pedido_id" value={pedido.id} />
          <input type="hidden" name="id" value={v.id} />
          <button
            type="submit"
            aria-label={`Descartar V${v.numero}`}
            className="text-[11px] text-muted-foreground hover:text-destructive hover:underline"
          >
            Descartar
          </button>
        </FormAcao>
      ) : undefined,
  });

  // O popup da etapa (?tarefa=…): conteúdo à esquerda, comentários ao lado.
  const hrefEtapa = (pecaId: string, tarefaId: string) =>
    `/pedidos/${pedido.id}?peca=${pecaId}&etapa=${tarefaId}`;
  const ehMinha = (x: Tarefa) =>
    (x.status === "pendente" || x.status === "em_andamento") &&
    x.tipo !== "aprovacao_cliente" &&
    (x.pessoa_id
      ? x.pessoa_id === pessoa.id
      : x.cargo_id !== null && ativo.cargoIds.includes(x.cargo_id));
  const cargoDe = (id: string | null) =>
    cargos?.find((c) => c.id === id)?.nome as string | undefined;
  const chipsDe = (pecaId: string): EtapaChip[] =>
    tarefas
      .filter((x) => x.peca_id === pecaId && x.status !== "cancelada")
      .map((x) => ({
        id: x.id,
        ordem: x.ordem,
        titulo: x.titulo,
        area: areaDaEtapa(x.tipo, x.entrega, cargoDe(x.cargo_id)),
        status: x.status,
        quem:
          x.tipo === "aprovacao_cliente"
            ? "Cliente"
            : x.pessoa_id
              ? (nomeDe(x.pessoa_id) ?? "—")
              : (cargoDe(x.cargo_id) ?? "Sem responsável"),
        minha: ehMinha(x),
        devolvida: Boolean(x.motivo_devolucao),
        atrasada:
          x.status === "em_andamento" &&
          situacaoDoPrazo(x.prazo, hoje) === "atrasada",
        href: hrefEtapa(pecaId, x.id),
        prazo: x.prazo,
      }));

  const menuDasEtapas = (pecaId: string, pecaStatus: string) => ({
    pedidoId: pedido.id,
    pecaId,
    podePrazo: gerencia || podeTriar,
    podeExcluir:
      gerencia && pecaStatus !== "cancelada" && pecaStatus !== "concluida",
    definirPrazo: definirPrazoTarefa,
    excluir: excluirTarefa,
  });

  // O popup da tarefa (a peça): situação, linha de etapas, a etapa escolhida e os comentários.
  const popupDaTarefa = () => {
    if (!pecaAberta) return null;
    const peca = pecaAberta;
    const abertas = tarefas.filter(
      (x) => x.peca_id === peca.id && x.status !== "cancelada",
    );
    const atual = etapaAtualDe(abertas);
    const t =
      abertas.find((x) => x.id === etapaPedida) ??
      atual ??
      abertas[abertas.length - 1];
    if (!t) return null;
    const doItem = tarefas.filter((x) => x.peca_id === peca.id);
    const dasVersoes = versoes.filter((v) => v.peca_id === peca.id);
    const refsDaPeca = referencias.filter((r) => r.peca_id === peca.id);
    const formato = formatos?.find((f) => f.id === peca.formato_id)?.nome;
    const pode = podeConcluir(t);
    const falta = faltaDaTarefa(t);
    const sit =
      t.status === "concluida" || t.status === "cancelada"
        ? "proxima"
        : situacaoDoPrazo(t.prazo, hoje);
    const candidatos = equipe.filter(
      (m) =>
        (t.cargo_id !== null && m.cargo_ids.includes(t.cargo_id)) || m.gestao,
    );
    const aprovInterna = t.tipo === "aprovacao_interna";
    const aprovCliente = t.tipo === "aprovacao_cliente";
    const vigentes = dasVersoes.filter((v) => v.estado !== "substituida");
    // a aprovação interna revisa o que a etapa de trabalho anterior entregou: briefing, conteúdo ou arquivo
    const revisada = aprovInterna ? etapaRevisadaPor(abertas, t) : undefined;
    const revisaArquivo = revisada?.entrega === "arquivo";
    const conteudoRevisado = (briefingDe.get(peca.id)?.conteudo ?? "").trim();
    const paraAprovar = aprovCliente
      ? (dasVersoes.find((v) => v.estado === "enviada") ?? vigentes[0])
      : revisaArquivo
        ? (dasVersoes.find(
            (v) => v.tarefa_id === revisada?.id && v.estado === "interna",
          ) ??
          dasVersoes.find((v) => v.estado === "interna") ??
          vigentes[0])
        : undefined;
    const temEtapaArquivo = doItem.some(
      (x) => x.entrega === "arquivo" && x.status !== "cancelada",
    );
    const semArquivo = aprovInterna && revisaArquivo && !paraAprovar;
    const recebeVersao =
      peca.status !== "cancelada" &&
      peca.status !== "concluida" &&
      pedido.estado === "em_producao";
    const rodadas = textoRodadas(
      peca.rodadas_ajuste_usadas,
      clienteFicha?.rodadas_ajuste ?? 2,
    );
    const outras = dasVersoes.filter((v) => v.id !== paraAprovar?.id);
    const anotacoesDaVersao = (versaoId: string | undefined) =>
      (anotacoesBd ?? [])
        .filter((a) => a.versao_id === versaoId)
        .map((a) => ({
          arquivo_id: (a.arquivo_id as string | null) ?? null,
          id: a.id as string,
          x: Number(a.x),
          y: Number(a.y),
          texto: a.texto as string,
          origem: a.origem as "equipe" | "cliente",
          criado_em: a.criado_em as string,
          resolvida: a.resolvida_em !== null,
          autor:
            a.origem === "cliente"
              ? "Cliente"
              : (a.criado_por && nomeDe(a.criado_por as string)) || "Equipe",
          podeRemover: a.criado_por === pessoa.id || gestao,
        }));
    const anotacoesDaArte = anotacoesDaVersao(paraAprovar?.id);
    // etapa de trabalho devolvida: o que o cliente (ou a revisão) pediu na última versão com comentários,
    // mesmo que essa versão já tenha sido substituída ou reaberta
    const versaoComentada =
      t.tipo === "trabalho" && t.motivo_devolucao && t.status === "em_andamento"
        ? [...dasVersoes]
            .sort((a, b) => b.numero - a.numero)
            .find((v) => anotacoesDaVersao(v.id).length > 0)
        : undefined;
    const anotacoesAnteriores = anotacoesDaVersao(versaoComentada?.id);
    const comentarios = (comentariosBd ?? [])
      .filter((c) => c.peca_id === peca.id)
      .map((c) => ({
        id: c.id as string,
        texto: c.texto as string,
        criado_em: c.criado_em as string,
        autor:
          (c.criado_por && nomeDe(c.criado_por as string)) ||
          (c.autor_nome as string | null) ||
          "Equipe",
        visivelCliente: Boolean(c.visivel_cliente) && !c.autor_cliente,
        doCliente: Boolean(c.autor_cliente),
        anexos: (anexosComBd ?? [])
          .filter((a) => a.comentario_id === c.id)
          .map((a) => ({
            id: a.id as string,
            nome: a.nome as string,
            url: urlsAnexosCom.get(a.caminho as string) ?? null,
          })),
        etapa: c.tarefa_id
          ? (tarefas.find((x) => x.id === c.tarefa_id)?.titulo ?? null)
          : null,
        podeRemover: c.criado_por === pessoa.id || gestao,
      }));
    const cargoNome = cargos?.find((c) => c.id === t.cargo_id)?.nome;
    const concluir = (rotulo: string) => (
      <FormAcao acao={concluirTarefa}>
        <input type="hidden" name="pedido_id" value={pedido.id} />
        <input type="hidden" name="id" value={t.id} />
        {/* depois de concluir, a tela vai para a etapa atual da peça */}
        <input type="hidden" name="ir_para_atual" value={peca.id} />
        <BotaoEnviar
          disabled={Boolean(falta) || (aprovInterna && semArquivo)}
          title={
            falta ??
            (aprovInterna && semArquivo
              ? "Ainda não há arquivo para aprovar."
              : undefined)
          }
        >
          <Check className="size-4" /> {rotulo}
        </BotaoEnviar>
      </FormAcao>
    );

    // "Com quem está" e "o que você pode fazer", em uma frase para cada pessoa
    const nomeDaVez = (x: Tarefa) =>
      x.tipo === "aprovacao_cliente"
        ? "o cliente"
        : x.pessoa_id
          ? (nomeDe(x.pessoa_id) ?? "—")
          : `${cargoDe(x.cargo_id) ?? "a equipe"} (ninguém escalado)`;
    const minhaDepois = abertas.find((x) => x.id !== atual?.id && ehMinha(x));
    let faixa: React.ReactNode;
    {
      const base = "rounded-xl border px-4 py-3 text-sm";
      if (peca.status === "cancelada") {
        faixa = (
          <div className={cn(base, "bg-muted text-muted-foreground")}>
            <strong>Peça cancelada.</strong> Nada mais a fazer aqui.
          </div>
        );
      } else if (!atual) {
        faixa = (
          <div
            className={cn(base, "border-green-200 bg-green-50 text-green-900")}
          >
            <strong>Todas as etapas foram concluídas.</strong>
          </div>
        );
      } else if (podeConcluir(atual)) {
        faixa = (
          <div
            className={cn(base, "border-green-300 bg-green-50 text-green-900")}
          >
            <strong>É a sua vez: {atual.titulo}.</strong>{" "}
            {atual.id === t.id
              ? t.tipo === "aprovacao_interna"
                ? "Revise abaixo e aprove ou devolva."
                : "Faça o que a etapa pede e conclua aqui embaixo."
              : "Abra a etapa na linha acima."}
            {atual.prazo && ` Prazo: ${dataBr(atual.prazo)}.`}
          </div>
        );
      } else {
        faixa = (
          <div
            className={cn(
              base,
              atual.tipo === "aprovacao_cliente"
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : "border-blue-200 bg-blue-50 text-blue-900",
            )}
          >
            <strong>
              Travada com {nomeDaVez(atual)}: {atual.titulo}.
            </strong>{" "}
            {atual.prazo && `Prazo: ${dataBr(atual.prazo)}. `}
            {atual.tipo === "aprovacao_cliente"
              ? gestao
                ? "O cliente aprova ou pede ajuste; você também pode decidir em nome dele."
                : "O cliente aprova ou pede ajuste."
              : minhaDepois
                ? `A sua etapa, "${minhaDepois.titulo}", começa depois desta. Você será avisado.`
                : atual.cargo_id !== null &&
                    ativo.cargoIds.includes(atual.cargo_id)
                  ? atual.pessoa_id
                    ? "É do seu cargo, mas foi escalada para outra pessoa."
                    : "É do seu cargo e está sem responsável. Peça à gestão para escalar alguém."
                  : "Você só acompanha esta peça."}
          </div>
        );
      }
    }

    return (
      <ModalRota
        voltar={`/pedidos/${pedido.id}`}
        titulo={`${peca.titulo}: ${t.titulo}`}
      >
        <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,1fr)_21rem] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
          <div className="flex min-h-0 flex-col gap-5 p-6 md:overflow-y-auto [&>*]:shrink-0">
            <header className="flex flex-col gap-2 pr-10">
              <p className="text-xs text-muted-foreground">
                Pedido #{pedido.numero} · {cliente?.nome}
                {peca.data_publicacao &&
                  ` · publica em ${dataBr(peca.data_publicacao)}`}
              </p>
              <h2 className="text-xl font-bold tracking-tight">
                {peca.titulo}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
                    COR_STATUS_PECA[peca.status],
                  )}
                >
                  {STATUS_PECA[peca.status]}
                </span>
                {atual && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
                    {areaDaEtapa(
                      atual.tipo,
                      atual.entrega,
                      cargoDe(atual.cargo_id),
                    )}
                  </span>
                )}
                {atual && situacaoDoPrazo(atual.prazo, hoje) === "atrasada" && (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-red-700 uppercase">
                    Atrasada
                  </span>
                )}
                {(pedido.prioridade === "urgente" ||
                  pedido.prioridade === "alta") && (
                  <span className="rounded bg-red-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-red-700 uppercase">
                    {PRIORIDADE[pedido.prioridade]}
                  </span>
                )}
                {peca.excedente && (
                  <span className="rounded bg-blue-50 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-blue-700 uppercase">
                    Excedente
                  </span>
                )}
                <TipoPecaTag tipo={peca.tipo} />
                {formato && (
                  <span className="rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {formato}
                  </span>
                )}
                {peca.plataforma && (
                  <span className="rounded border px-2 py-0.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    {peca.plataforma}
                  </span>
                )}
              </div>
            </header>

            {faixa}

            {peca.marca_id && (
              <p className="flex items-center gap-2 text-sm">
                <span
                  className="size-2.5 rounded-full"
                  style={{
                    backgroundColor:
                      marcas.find((m) => m.id === peca.marca_id)?.cor ??
                      "#94a3b8",
                  }}
                  aria-hidden="true"
                />
                Marca: {marcas.find((m) => m.id === peca.marca_id)?.nome}
              </p>
            )}
            {podeVerTemas && (
              <TemaDaPeca
                pedidoId={pedido.id}
                pecaId={peca.id}
                temaId={peca.tema_id}
                temas={temasDoCliente}
                podeEditar={temaEditavel(peca)}
              />
            )}

            <LinhaEtapas
              etapas={chipsDe(peca.id)}
              selecionada={t.id}
              menu={menuDasEtapas(peca.id, peca.status)}
            />

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-4">
              <h3 className="text-base font-semibold">
                Etapa {t.ordem}: {t.titulo}
              </h3>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  t.status === "concluida"
                    ? "bg-green-50 text-green-700"
                    : t.status === "em_andamento"
                      ? "bg-amber-50 text-amber-800"
                      : "bg-slate-100 text-slate-700",
                )}
              >
                {STATUS_TAREFA[t.status]}
              </span>
              <span className="text-xs text-muted-foreground">
                {TIPO_TAREFA[t.tipo]}
                {cargoNome && ` · ${cargoNome}`}
              </span>
              <div className="ml-auto">
                <MenuTarefa
                  pedidoId={pedido.id}
                  pecaId={peca.id}
                  tarefaId={t.id}
                  titulo={t.titulo}
                  prazo={t.prazo}
                  podePrazo={
                    (gerencia || podeTriar) &&
                    (t.status === "pendente" || t.status === "em_andamento")
                  }
                  podeExcluir={
                    gerencia &&
                    (t.status === "pendente" || t.status === "em_andamento") &&
                    peca.status !== "cancelada" &&
                    peca.status !== "concluida"
                  }
                  definirPrazo={definirPrazoTarefa}
                  excluir={excluirTarefa}
                />
              </div>
              {atual && atual.id !== t.id && (
                <Link
                  href={hrefEtapa(peca.id, atual.id)}
                  scroll={false}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Ir para a etapa atual ({atual.titulo})
                </Link>
              )}
            </div>
            {t.status === "pendente" && atual && (
              <p className="-mt-3 text-xs text-muted-foreground">
                Esta etapa só começa quando “{atual.titulo}” terminar.
              </p>
            )}

            <dl className="grid gap-3 rounded-lg border bg-muted/30 p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Responsável</dt>
                <dd>
                  {!aprovCliente &&
                  t.status !== "concluida" &&
                  t.status !== "cancelada" &&
                  podeTriar ? (
                    <FormAcao
                      acao={atribuirTarefa}
                      className="flex items-center gap-1.5"
                    >
                      <input type="hidden" name="pedido_id" value={pedido.id} />
                      <input type="hidden" name="id" value={t.id} />
                      <label htmlFor={`resp-${t.id}`} className="sr-only">
                        Responsável por {t.titulo}
                      </label>
                      <select
                        id={`resp-${t.id}`}
                        name="pessoa_id"
                        defaultValue={t.pessoa_id ?? ""}
                        className={cn(seletor, "h-8 min-w-0 flex-1 text-xs")}
                      >
                        <option value="">Sem responsável</option>
                        {candidatos.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.nome}
                          </option>
                        ))}
                      </select>
                      <BotaoEnviar variante="ghost" className="h-8">
                        OK
                      </BotaoEnviar>
                    </FormAcao>
                  ) : t.pessoa_id ? (
                    (nomeDe(t.pessoa_id) ?? "—")
                  ) : aprovCliente ? (
                    "Cliente"
                  ) : (
                    "Sem responsável"
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Prazo</dt>
                <dd
                  className={cn(
                    sit === "atrasada" && "font-semibold text-destructive",
                    sit === "hoje" && "font-semibold text-amber-800",
                  )}
                >
                  {t.prazo ? dataBr(t.prazo) : "sem prazo"}
                  {sit === "atrasada" && " · atrasada"}
                  {sit === "hoje" && " · hoje"}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">
                  Quem pode concluir
                </dt>
                <dd>
                  {aprovCliente
                    ? "O cliente (ou a gestão, em nome dele)"
                    : t.pessoa_id
                      ? `${nomeDe(t.pessoa_id) ?? "O responsável"} e a gestão`
                      : `Quem tem o cargo ${cargoNome ?? "da etapa"} e a gestão`}
                </dd>
              </div>
            </dl>

            {t.motivo_devolucao && t.status === "em_andamento" && (
              <p className="rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-800">
                <strong>Devolvida:</strong> {t.motivo_devolucao}
              </p>
            )}

            {versaoComentada && (
              <section
                aria-label="Comentários da versão anterior"
                className="rounded-xl border-2 border-orange-300 bg-card p-4"
              >
                <h3 className="mb-1 text-sm font-semibold">
                  Comentários na versão {versaoComentada.numero}
                </h3>
                {versaoComentada.comentario_decisao && (
                  <p className="mb-3 text-sm text-muted-foreground">
                    {versaoComentada.comentario_decisao}
                  </p>
                )}
                <PaginasDaVersao
                  versao={versaoComentada}
                  extras={extrasDeVersoes}
                  urls={urls}
                  pedidoId={pedido.id}
                  anotacoes={anotacoesAnteriores}
                  anotavel
                  podeComentar={false}
                  podeResolver
                />
                <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-sm">
                  {anotacoesAnteriores.map((a) => (
                    <li
                      key={a.id}
                      className={a.resolvida ? "line-through opacity-60" : ""}
                    >
                      <span className="text-xs text-muted-foreground">
                        {a.autor}:{" "}
                      </span>
                      {a.texto}
                    </li>
                  ))}
                </ol>
              </section>
            )}

            {(aprovInterna || aprovCliente) && (
              <section
                aria-label="Peça para aprovar"
                className="rounded-xl border-2 border-primary/30 bg-card p-4"
              >
                <h3 className="mb-3 text-sm font-semibold">
                  {aprovCliente
                    ? "Peça enviada ao cliente"
                    : revisaArquivo
                      ? "Peça para aprovar"
                      : revisada?.entrega === "conteudo"
                        ? "Conteúdo para aprovar"
                        : revisada?.entrega === "briefing"
                          ? "Briefing para aprovar"
                          : "Etapa para aprovar"}
                </h3>
                {aprovCliente || revisaArquivo ? (
                  paraAprovar ? (
                    <>
                      <PaginasDaVersao
                        versao={paraAprovar}
                        extras={extrasDeVersoes}
                        urls={urls}
                        pedidoId={pedido.id}
                        anotacoes={anotacoesDaArte}
                        anotavel
                        podeComentar
                        podeResolver
                      />
                      {paraAprovar.observacao && (
                        <p className="mt-2 text-sm text-muted-foreground">
                          {paraAprovar.observacao}
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      Nenhum arquivo foi enviado para esta peça ainda.
                    </p>
                  )
                ) : revisada?.entrega === "conteudo" ? (
                  conteudoRevisado ? (
                    <div className="rounded-lg bg-muted/50 p-3 text-sm whitespace-pre-wrap">
                      {conteudoRevisado}
                    </div>
                  ) : (
                    <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
                      O conteúdo ainda não foi escrito.
                    </p>
                  )
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Confira o briefing da peça logo abaixo e aprove ou devolva.
                  </p>
                )}
                {aprovInterna && pode && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
                    {concluir("Aprovar")}
                    {doItem.some(
                      (x) => x.tipo === "trabalho" && x.ordem < t.ordem,
                    ) && (
                      <Devolver
                        pedidoId={pedido.id}
                        tarefaId={t.id}
                        peca={peca.titulo}
                        rotulo
                      />
                    )}
                  </div>
                )}
                {aprovCliente && paraAprovar?.estado === "enviada" && (
                  <div className="mt-4 border-t pt-3">
                    <p className="text-sm text-muted-foreground">
                      Aguardando o cliente aprovar ou pedir ajuste.
                    </p>
                    {temPermissao(perms, "versoes.enviar_cliente") && (
                      <LinkAprovacao pecaId={peca.id} />
                    )}
                    {gestao && (
                      <DecidirVersao
                        pedidoId={pedido.id}
                        versaoId={paraAprovar.id}
                        rotulo={`V${paraAprovar.numero} de ${peca.titulo}`}
                      />
                    )}
                  </div>
                )}
              </section>
            )}

            {t.entrega === "arquivo" && t.status === "em_andamento" && pode && (
              <section
                aria-label="Enviar arquivo"
                className="rounded-xl border border-dashed bg-muted/30 p-4"
              >
                <h3 className="mb-1 text-sm font-semibold">
                  Envie o arquivo da peça
                </h3>
                <p className="mb-3 text-xs text-muted-foreground">
                  Ele fica como versão interna e só vai para o cliente depois da
                  aprovação interna.
                </p>
                <EnviarVersao
                  pedidoId={pedido.id}
                  pecaId={peca.id}
                  peca={peca.titulo}
                />
              </section>
            )}

            {(doItem.some(
              (x) => x.entrega === "briefing" || x.entrega === "conteudo",
            ) ||
              briefingDe.has(peca.id) ||
              refsDaPeca.length > 0) && (
              <div className="overflow-hidden rounded-xl border [&>div]:border-b-0">
                <BriefingDaPeca
                  pedidoId={pedido.id}
                  pecaId={peca.id}
                  peca={peca.titulo}
                  briefing={briefingDe.get(peca.id) ?? null}
                  doPedido={{
                    objetivo: pedido.objetivo,
                    briefing: pedido.briefing,
                  }}
                  podeEditarBriefing={editaBriefing(peca)}
                  podeEditarConteudo={editaConteudo(peca)}
                  briefingEmAndamento={
                    doItem.some(
                      (x) =>
                        x.entrega === "briefing" && x.status === "em_andamento",
                    ) && editaBriefing(peca)
                  }
                  conteudoEmAndamento={
                    doItem.some(
                      (x) =>
                        x.entrega === "conteudo" && x.status === "em_andamento",
                    ) && editaConteudo(peca)
                  }
                  mostrarConteudo={
                    doItem.some((x) => x.entrega === "conteudo") ||
                    Boolean(briefingDe.get(peca.id)?.conteudo)
                  }
                  referencias={
                    <PainelReferencias
                      pedidoId={pedido.id}
                      pecaId={peca.id}
                      itens={refsDaPeca}
                      podeAdicionar={aberta(peca)}
                      titulo="Referências da peça"
                      vazio="Nenhum link ou arquivo de referência nesta peça."
                      urls={urls}
                    />
                  }
                />
              </div>
            )}

            {(outras.length > 0 ||
              (recebeVersao && !temEtapaArquivo) ||
              (!paraAprovar &&
                dasVersoes.length === 0 &&
                (t.entrega === "arquivo" || revisaArquivo))) && (
              <section aria-label="Arquivos da peça">
                <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-sm font-semibold">
                    {paraAprovar ? "Outras versões" : "Arquivos da peça"}
                  </h3>
                  {rodadas && (
                    <span className="text-xs text-muted-foreground">
                      {rodadas}
                    </span>
                  )}
                </div>
                {outras.length > 0 ? (
                  <GradeMiniaturas
                    itens={outras.map((v) => itemDaVersao(v, true))}
                  />
                ) : (
                  !paraAprovar && (
                    <p className="text-sm text-muted-foreground">
                      Nenhum arquivo enviado ainda.
                    </p>
                  )
                )}
                {outras.some((v) => v.observacao || v.comentario_decisao) && (
                  <ul className="mt-3 flex flex-col gap-1.5 text-xs">
                    {outras
                      .filter((v) => v.observacao || v.comentario_decisao)
                      .map((v) => (
                        <li
                          key={v.id}
                          className="rounded-md bg-muted px-2.5 py-1.5"
                        >
                          <strong>V{v.numero}</strong>
                          {v.observacao && ` · ${v.observacao}`}
                          {v.comentario_decisao &&
                            ` · ${
                              v.decidida_pela_equipe
                                ? "Decidido pela equipe, em nome do cliente:"
                                : "Cliente:"
                            } ${v.comentario_decisao}`}
                        </li>
                      ))}
                  </ul>
                )}
                {gestao &&
                  !aprovCliente &&
                  outras
                    .filter((v) => v.estado === "enviada")
                    .map((v) => (
                      <DecidirVersao
                        key={v.id}
                        pedidoId={pedido.id}
                        versaoId={v.id}
                        rotulo={`V${v.numero} de ${peca.titulo}`}
                      />
                    ))}
                {recebeVersao && !temEtapaArquivo && (
                  <div className="mt-3">
                    <EnviarVersao
                      pedidoId={pedido.id}
                      pecaId={peca.id}
                      peca={peca.titulo}
                    />
                  </div>
                )}
              </section>
            )}

            {paraAprovar?.comentario_decisao && (
              <p className="rounded-md bg-muted px-3 py-2 text-xs">
                <strong>
                  {paraAprovar.decidida_pela_equipe
                    ? "Decidido pela equipe, em nome do cliente:"
                    : "Cliente:"}
                </strong>{" "}
                {paraAprovar.comentario_decisao}
              </p>
            )}

            {t.tipo === "trabalho" && pode ? (
              <div className="sticky bottom-0 -mx-6 -mb-6 mt-auto flex flex-wrap items-center gap-3 border-t bg-card px-6 py-3">
                {concluir("Concluir etapa")}
                {falta && (
                  <span className="text-xs text-amber-800">
                    Para concluir: {falta.replace(/\.$/, "").toLowerCase()}.
                  </span>
                )}
              </div>
            ) : (
              !(aprovInterna && pode) &&
              !(aprovCliente && paraAprovar?.estado === "enviada") && (
                <p className="text-xs text-muted-foreground">
                  {t.status === "concluida"
                    ? "Etapa concluída."
                    : t.status === "cancelada"
                      ? "Etapa cancelada."
                      : t.status === "pendente"
                        ? "Esta etapa começa quando as anteriores terminarem."
                        : "Esta etapa está com outra pessoa."}
                </p>
              )
            )}
            {aprovCliente && pode && !paraAprovar?.estado && (
              <div className="flex">{concluir("Concluir etapa")}</div>
            )}
          </div>

          <aside className="min-h-0 border-t bg-muted/30 p-4 md:overflow-hidden md:border-t-0 md:border-l">
            <Comentarios
              pedidoId={pedido.id}
              pecaId={peca.id}
              tarefaId={t.id}
              itens={comentarios}
              podeComentar={pedido.estado !== "cancelado"}
              equipe={[
                ...equipe.map((m) => ({ id: m.id, nome: m.nome })),
                ...(etapaDoCliente(t) ? contatosCliente : []),
              ]}
              nomesDestaque={[
                ...equipe.map((m) => m.nome),
                ...contatosCliente.map((m) => m.nome),
              ]}
              euId={pessoa.id}
            />
          </aside>
        </div>
      </ModalRota>
    );
  };

  // tipos em destaque: o que o cliente pediu (antes da triagem) ou o que o atendimento confirmou nas peças
  const tiposDoPedido = ordenarTipos(
    pecas.length ? pecas.map((p) => p.tipo) : (pedido.tipos_solicitados ?? []),
  );

  return (
    <>
      <BotaoVoltar padrao="/pedidos" nomePadrao="Pedidos" />

      <header className="-mt-2 flex flex-wrap items-start gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] font-bold tracking-tight">
            <span className="mr-2 text-muted-foreground">#{pedido.numero}</span>
            {pedido.titulo}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            <Link
              href={`/clientes/${pedido.cliente_id}`}
              className="font-medium text-foreground hover:underline"
            >
              {cliente?.nome}
            </Link>
            {contrato && (
              <>
                {" · contrato "}
                <Link
                  href={`/clientes/${pedido.cliente_id}/contratos`}
                  className="hover:underline"
                >
                  {contrato.titulo}
                </Link>
              </>
            )}
            {` · prioridade ${PRIORIDADE[pedido.prioridade].toLowerCase()}`}
            {pedido.complexidade && ` · ${COMPLEXIDADE[pedido.complexidade]}`}
          </p>
          {tiposDoPedido.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {tiposDoPedido.map((t) => (
                <TipoPecaTag
                  key={t}
                  tipo={t}
                  rotulo={
                    t === "outros" && pedido.tipo_outro
                      ? `Outro: ${pedido.tipo_outro}`
                      : undefined
                  }
                />
              ))}
              {pedido.estado === "triagem" && (
                <span className="text-xs text-muted-foreground">
                  pedido pelo cliente, a triagem confirma
                </span>
              )}
            </div>
          )}
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
            {datasDoPedido(pedido).map((d) => (
              <span key={d.rotulo}>
                {d.rotulo}: <b className="text-foreground">{d.valor}</b>
              </span>
            ))}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span
            className={cn(
              "rounded-full px-2.5 py-1 text-xs font-medium",
              COR_ESTADO_PEDIDO[pedido.estado],
            )}
          >
            {ESTADO_PEDIDO[pedido.estado]}
          </span>
          <span className="text-xs text-muted-foreground">
            O cliente vê: {ROTULO_FASE[fase]}
          </span>
        </div>
      </header>

      <Suspense fallback={null}>
        <AvisosDoCliente clienteId={pedido.cliente_id} />
      </Suspense>

      {prorrogacoes.map((x) => {
        const peca = pecas.find((p) => p.id === x.peca_id);
        return (
          <section
            key={x.id}
            aria-label="Prorrogação aguardando decisão"
            className="rounded-xl border-2 border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950"
          >
            <h2 className="text-base font-semibold">
              Decida a prorrogação: {peca?.titulo}
            </h2>
            <p className="mt-1">
              O cliente não aprovou no prazo. A tarefa de aprovação já andou 1
              dia útil, mas as etapas seguintes e a data de publicação ainda
              estão como estavam.
              {peca?.data_publicacao && x.nova_publicacao
                ? ` Se empurrar, a publicação vai de ${dataBr(peca.data_publicacao)} para ${dataBr(x.nova_publicacao)}.`
                : ""}{" "}
              Confira se a peça tem data fixa (data comemorativa, campanha)
              antes de empurrar.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {[
                {
                  aprovar: "true",
                  rotulo: "Empurrar as datas e avisar o cliente",
                },
                { aprovar: "false", rotulo: "Manter as datas" },
              ].map((b) => (
                <FormAcao key={b.aprovar} acao={decidirProrrogacao} mostrarOk>
                  <input type="hidden" name="pedido_id" value={pedido.id} />
                  <input type="hidden" name="id" value={x.id} />
                  <input type="hidden" name="aprovar" value={b.aprovar} />
                  <BotaoEnviar
                    variante={b.aprovar === "true" ? "default" : "outline"}
                  >
                    {b.rotulo}
                  </BotaoEnviar>
                </FormAcao>
              ))}
            </div>
          </section>
        );
      })}

      {podeTriar && pedido.estado !== "cancelado" && (
        <FormAcao
          acao={definirPrazoPedido}
          mostrarOk
          className="flex flex-col gap-3 rounded-xl border bg-card px-5 py-4 text-sm"
        >
          <input type="hidden" name="pedido_id" value={pedido.id} />
          <div>
            <h2 className="text-base font-semibold">Prazo do pedido</h2>
            <p className="text-muted-foreground">
              {pedido.prazo_sugerido
                ? `O cliente sugeriu ${dataBr(pedido.prazo_sugerido)}. `
                : "O cliente não sugeriu prazo. "}
              {pedido.prazo_prometido
                ? `Prazo oficial: ${dataBr(pedido.prazo_prometido)}${
                    pedido.prazo_situacao === "alterado"
                      ? " (outra data defendida pelo atendimento)"
                      : ""
                  }.`
                : "Falta confirmar ou definir o prazo oficial."}
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 font-medium">
              Prazo oficial
              <input
                type="date"
                name="prazo"
                required
                defaultValue={
                  pedido.prazo_prometido ?? pedido.prazo_sugerido ?? ""
                }
                className={cn(seletor, "h-9 w-44")}
              />
            </label>
            <label className="flex min-w-64 flex-1 flex-col gap-1 font-medium">
              Se for diferente do sugerido, explique ao cliente
              <input
                type="text"
                name="justificativa"
                maxLength={1000}
                defaultValue={pedido.prazo_justificativa ?? ""}
                placeholder="Ex.: a equipe está com a campanha do mês até o dia 27"
                className={cn(seletor, "h-9")}
              />
            </label>
            <BotaoEnviar className="h-9">
              {pedido.prazo_prometido ? "Atualizar prazo" : "Confirmar prazo"}
            </BotaoEnviar>
          </div>
        </FormAcao>
      )}

      {pecas.map((peca) => {
        const doItem = tarefas.filter((t) => t.peca_id === peca.id);
        const formato = formatos?.find((f) => f.id === peca.formato_id)?.nome;
        const emAndamento = doItem.filter((t) => t.status === "em_andamento");
        const ativas = doItem.filter((t) => t.status !== "cancelada");
        const feitas = ativas.filter((t) => t.status === "concluida").length;
        const atual = emAndamento[0];
        const recentes = versoes
          .filter((v) => v.peca_id === peca.id && v.estado !== "substituida")
          .slice(0, 4);
        return (
          <section
            key={peca.id}
            id={`peca-${peca.id}`}
            aria-label={peca.titulo}
            className="scroll-mt-4 overflow-hidden rounded-xl border bg-card"
          >
            <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold">{peca.titulo}</h2>
                <p className="text-xs text-muted-foreground">
                  {[
                    formato,
                    peca.plataforma,
                    peca.data_publicacao &&
                      `publica em ${dataBr(peca.data_publicacao)}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              {peca.excedente && (
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">
                  Excedente autorizado
                </span>
              )}
              <span className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
                    COR_STATUS_PECA[peca.status],
                  )}
                >
                  {STATUS_PECA[peca.status]}
                </span>
                {atual && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-white uppercase">
                    {areaDaEtapa(
                      atual.tipo,
                      atual.entrega,
                      cargoDe(atual.cargo_id),
                    )}
                  </span>
                )}
                {atual && situacaoDoPrazo(atual.prazo, hoje) === "atrasada" && (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-red-700 uppercase">
                    Atrasada
                  </span>
                )}
              </span>
              {!["cancelada", "concluida"].includes(peca.status) && (
                <LegendaDaPeca
                  pedidoId={pedido.id}
                  pecaId={peca.id}
                  legenda={peca.legenda}
                />
              )}
              {podeTriar &&
                !["cancelada", "concluida", "publicada"].includes(
                  peca.status,
                ) &&
                doItem.some(
                  (x) =>
                    x.tipo === "aprovacao_cliente" && x.status === "concluida",
                ) &&
                !doItem.some(
                  (x) => x.pos_publicacao && x.status === "concluida",
                ) && (
                  <ReabrirPeca
                    pedidoId={pedido.id}
                    pecaId={peca.id}
                    peca={peca.titulo}
                    etapas={doItem
                      .filter(
                        (x) =>
                          x.tipo === "trabalho" &&
                          !x.pos_publicacao &&
                          x.status !== "cancelada" &&
                          x.ordem <
                            Math.max(
                              ...doItem
                                .filter((y) => y.tipo === "aprovacao_cliente")
                                .map((y) => y.ordem),
                            ),
                      )
                      .sort((a, b) => a.ordem - b.ordem)
                      .map((x) => ({ id: x.id, titulo: x.titulo }))}
                  />
                )}
              {podeTriar &&
                peca.status !== "cancelada" &&
                peca.status !== "concluida" && (
                  <FormAcao acao={cancelarPeca}>
                    <input type="hidden" name="pedido_id" value={pedido.id} />
                    <input type="hidden" name="id" value={peca.id} />
                    <button
                      type="submit"
                      aria-label={`Cancelar ${peca.titulo}`}
                      title="Cancelar peça (devolve a franquia)"
                      className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </FormAcao>
                )}
            </header>
            {ativas.length > 0 ? (
              <div className="flex flex-col gap-3 px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1 basis-60">
                    <div className="text-sm font-medium">
                      {atual
                        ? `Etapa atual: ${atual.titulo}`
                        : feitas === ativas.length
                          ? "Todas as etapas concluídas"
                          : "Aguardando"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {feitas} de {ativas.length} etapas
                      {atual &&
                        (atual.pessoa_id
                          ? ` · com ${nomeDe(atual.pessoa_id) ?? "—"}`
                          : atual.tipo === "aprovacao_cliente"
                            ? " · com o cliente"
                            : atual.cargo_id
                              ? ` · ${cargos?.find((c) => c.id === atual.cargo_id)?.nome ?? ""}`
                              : "")}
                      {atual?.prazo && ` · prazo ${dataBr(atual.prazo)}`}
                    </div>
                    {atual?.motivo_devolucao && (
                      <p className="mt-1 rounded-md bg-orange-50 px-2 py-1 text-xs text-orange-800">
                        <strong>Devolvida:</strong> {atual.motivo_devolucao}
                      </p>
                    )}
                  </div>
                  {atual && (
                    <Link
                      href={hrefEtapa(peca.id, atual.id)}
                      scroll={false}
                      className="inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
                    >
                      Abrir tarefa
                    </Link>
                  )}
                </div>
                <LinhaEtapas
                  etapas={chipsDe(peca.id)}
                  menu={menuDasEtapas(peca.id, peca.status)}
                />
                {recentes.length > 0 && (
                  <GradeMiniaturas
                    className="sm:grid-cols-4"
                    itens={recentes.map((v) => itemDaVersao(v, false))}
                  />
                )}
                {tipoPublica(peca.tipo as TipoPeca) &&
                  (() => {
                    const comArte = recentes.find(
                      (v) =>
                        midiasDaVersao(v, extrasDeVersoes, urls).length > 0,
                    );
                    if (!comArte) {
                      return (
                        <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
                          {recentes.length
                            ? 'Prévia "como vai ficar postado": a versão enviada não é imagem nem vídeo (por exemplo, PDF), então não há como simular o feed.'
                            : 'Prévia "como vai ficar postado": aparece assim que o design subir a primeira arte desta peça.'}
                        </p>
                      );
                    }
                    return (
                      <PreviaDestacada
                        titulo={`Ver como vai ficar postado (versão ${comArte.numero})`}
                      >
                        {!peca.legenda && (
                          <p className="mb-2 text-center text-xs text-amber-700">
                            A legenda ainda não foi preenchida. Use o botão
                            Legenda desta peça.
                          </p>
                        )}
                        <PreviaComoPostado
                          perfil={cliente?.nome ?? "perfil"}
                          plataforma={peca.plataforma}
                          legenda={peca.legenda}
                          midias={midiasDaVersao(
                            comArte,
                            extrasDeVersoes,
                            urls,
                          )}
                        />
                      </PreviaDestacada>
                    );
                  })()}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3 px-5 py-4">
                <p className="text-sm text-muted-foreground">
                  Esta peça está sem tarefas. Cadastre as tarefas do formato em
                  Configurações › Formatos e gere aqui.
                </p>
                {podeTriar && peca.status !== "cancelada" && (
                  <FormAcao acao={gerarTarefasDaPeca}>
                    <input type="hidden" name="pedido_id" value={pedido.id} />
                    <input type="hidden" name="id" value={peca.id} />
                    <BotaoEnviar>Gerar tarefas do formato</BotaoEnviar>
                  </FormAcao>
                )}
              </div>
            )}
          </section>
        );
      })}

      {(pedido.briefing || pedido.objetivo) && (
        <section
          aria-label="Briefing"
          className="rounded-xl border bg-card p-5"
        >
          <Recolhivel
            titulo="Briefing do pedido"
            resumo={pedido.objetivo ?? pedido.briefing?.split("\n")[0] ?? null}
          >
            {pedido.objetivo && (
              <p className="mb-3 text-sm">
                <strong>Objetivo:</strong> {pedido.objetivo}
              </p>
            )}
            {pedido.briefing && (
              <p className="text-sm whitespace-pre-wrap">{pedido.briefing}</p>
            )}
          </Recolhivel>
        </section>
      )}

      {(pedido.estado === "triagem" || pedido.estado === "em_producao") && (
        <section
          aria-label="Referências do pedido"
          className="rounded-xl border bg-card p-5"
        >
          <PainelReferencias
            pedidoId={pedido.id}
            itens={referencias.filter((r) => r.peca_id === null)}
            podeAdicionar
            titulo="Referências do pedido"
            recolhido
            vazio="Nenhum link ou arquivo de referência neste pedido."
            urls={urls}
          />
        </section>
      )}

      {pedido.estado === "triagem" && (
        <p className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm text-blue-900">
          <strong>Tarefa: triar este pedido.</strong>{" "}
          {pedido.triagem_responsavel_id
            ? `Com ${nomeDe(pedido.triagem_responsavel_id) ?? "o atendimento"}`
            : "Sem responsável: quem tem a triagem pega"}
          {pedido.prazo_triagem && `, até ${dataBr(pedido.prazo_triagem)}`}.
        </p>
      )}

      {pedido.estado === "triagem" &&
        podeTriar &&
        candidatosTriagem.length > 0 && (
          <FormAcao
            acao={reatribuirTriagem}
            mostrarOk
            className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-5 py-3 text-sm"
          >
            <input type="hidden" name="pedido_id" value={pedido.id} />
            <label htmlFor="triagem-pessoa" className="font-medium">
              Passar a triagem para
            </label>
            <select
              id="triagem-pessoa"
              name="pessoa_id"
              defaultValue={pedido.triagem_responsavel_id ?? ""}
              className={cn(seletor, "h-9 min-w-48")}
            >
              <option value="">Responsável padrão do atendimento</option>
              {candidatosTriagem.map((m) => (
                <option key={m.pessoa_id} value={m.pessoa_id}>
                  {m.nome}
                </option>
              ))}
            </select>
            <BotaoEnviar variante="ghost" className="h-9">
              Passar
            </BotaoEnviar>
          </FormAcao>
        )}

      {pedido.estado === "triagem" && podeTriar && (
        <section
          aria-labelledby="t-triagem"
          className="rounded-xl border bg-card p-5"
        >
          <h2 id="t-triagem" className="mb-1 text-base font-semibold">
            Triagem
          </h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Escolha o contrato e as peças. Cada peça reserva franquia e já nasce
            com as tarefas do formato.
          </p>
          <Triagem
            pedidoId={pedido.id}
            contratos={contratos}
            servicos={servicos}
            marcas={marcas}
            tiposSolicitados={pedido.tipos_solicitados ?? []}
            tipoOutro={pedido.tipo_outro}
            linkContratos={`/clientes/${pedido.cliente_id}/contratos`}
          />
        </section>
      )}
      {pedido.estado === "triagem" && !podeTriar && (
        <p className="rounded-xl border bg-card px-5 py-6 text-sm text-muted-foreground">
          Este pedido está aguardando a triagem do atendimento.
        </p>
      )}

      {popupDaTarefa()}

      {podeTriar && aberto && (
        <details className="rounded-xl border bg-card">
          <summary className="cursor-pointer px-5 py-3.5 text-sm font-semibold">
            Editar pedido ou cancelar
          </summary>
          <div className="flex flex-col gap-5 border-t p-5">
            <FormAcao
              acao={salvarPedido}
              mostrarOk
              className="flex flex-col gap-4"
            >
              <input type="hidden" name="id" value={pedido.id} />
              <CamposPedido p={pedido} prefixo="ed" />
              <div>
                <BotaoEnviar variante="outline">Salvar pedido</BotaoEnviar>
              </div>
            </FormAcao>
            <FormAcao
              acao={cancelarPedido}
              className="flex flex-wrap items-center gap-3 border-t pt-4"
            >
              <input type="hidden" name="id" value={pedido.id} />
              <BotaoEnviar variante="destructive">Cancelar pedido</BotaoEnviar>
              <span className="text-xs text-muted-foreground">
                As peças abertas são canceladas e a franquia reservada volta
                para o contrato.
              </span>
            </FormAcao>
          </div>
        </details>
      )}
    </>
  );
}
