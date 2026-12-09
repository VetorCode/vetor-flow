import Link from "next/link";
import { Check } from "lucide-react";
import { MenuTarefa } from "@/components/menu-tarefa";
import type { EstadoAcao } from "@/lib/erros-banco";
import type { StatusTarefa } from "@/lib/pedidos";
import { cn } from "@/lib/utils";

export type EtapaChip = {
  id: string;
  ordem: number;
  titulo: string;
  /** Quem faz: "Designer", "Aprovação interna", "Cliente"… */
  area: string;
  status: StatusTarefa;
  /** Nome da pessoa responsável (ou o cargo, se ninguém foi escalado). */
  quem: string;
  /** A etapa é da pessoa logada. */
  minha: boolean;
  devolvida: boolean;
  atrasada: boolean;
  href: string;
  prazo: string | null;
};

type Acao = (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;

/** Dados para o menu de três pontos de cada etapa. */
export type MenuDasEtapas = {
  pedidoId: string;
  pecaId: string;
  podePrazo: boolean;
  podeExcluir: boolean;
  definirPrazo: Acao;
  excluir: Acao;
};

const COR: Record<StatusTarefa, string> = {
  concluida: "border-green-200 bg-green-50",
  em_andamento: "border-amber-300 bg-amber-50 ring-1 ring-amber-300",
  pendente: "bg-muted/40 text-muted-foreground",
  cancelada: "opacity-40",
};

/** Linha de etapas da tarefa: onde está, com quem, o que já foi feito. Clicar abre a etapa. */
export function LinhaEtapas({
  etapas,
  selecionada,
  compacta = false,
  menu,
}: {
  etapas: EtapaChip[];
  selecionada?: string;
  compacta?: boolean;
  menu?: MenuDasEtapas;
}) {
  return (
    <ol
      aria-label="Etapas da tarefa"
      className="flex gap-2 overflow-x-auto pb-1"
    >
      {etapas.map((e) => (
        <li
          key={e.id}
          className={cn(
            "relative flex-1",
            compacta ? "min-w-[7.5rem]" : "min-w-[9.5rem]",
          )}
        >
          <Link
            href={e.href}
            scroll={false}
            aria-current={selecionada === e.id ? "step" : undefined}
            className={cn(
              "flex h-full flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left hover:brightness-95",
              COR[e.status],
              selecionada === e.id &&
                "outline-2 outline-offset-1 outline-primary",
            )}
          >
            <span className="flex items-center gap-1 text-[10px] font-semibold tracking-wide uppercase">
              {e.status === "concluida" ? (
                <Check className="size-3 text-green-700" />
              ) : (
                <span className="text-muted-foreground">{e.ordem}</span>
              )}
              <span className="truncate">{e.area}</span>
              {e.status === "em_andamento" && (
                <span className="ml-auto rounded bg-amber-400 px-1 text-[9px] text-amber-950">
                  AGORA
                </span>
              )}
            </span>
            <span
              className={cn(
                "truncate text-sm font-medium",
                e.status === "concluida" && "text-green-900",
              )}
            >
              {e.titulo}
            </span>
            {!compacta && (
              <span className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                <span className="truncate">{e.quem}</span>
                {e.minha && (
                  <span className="shrink-0 rounded bg-primary px-1 text-[9px] font-semibold text-primary-foreground">
                    VOCÊ
                  </span>
                )}
              </span>
            )}
            {e.devolvida && e.status === "em_andamento" && (
              <span className="text-[10px] font-semibold text-orange-700">
                DEVOLVIDA
              </span>
            )}
            {e.atrasada && (
              <span className="text-[10px] font-semibold text-destructive">
                ATRASADA
              </span>
            )}
          </Link>
          {menu && (
            <div className="absolute top-1 right-1">
              <MenuTarefa
                compacto
                pedidoId={menu.pedidoId}
                pecaId={menu.pecaId}
                tarefaId={e.id}
                titulo={e.titulo}
                prazo={e.prazo}
                podePrazo={
                  menu.podePrazo &&
                  (e.status === "pendente" || e.status === "em_andamento")
                }
                podeExcluir={
                  menu.podeExcluir &&
                  (e.status === "pendente" || e.status === "em_andamento")
                }
                definirPrazo={menu.definirPrazo}
                excluir={menu.excluir}
              />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
