import { useEffect, useState } from "react";
import type { criarClienteNavegador } from "@/lib/supabase/client";

export type BancoPulse = ReturnType<typeof criarClienteNavegador>;
export type Pessoa = { id: string; nome: string };
export type Grupo = Pessoa & {
  cliente_id: string;
  ativo: boolean;
  sla_minutos: number;
};

export type BasePulse = {
  clientes: Pessoa[];
  grupos: Grupo[];
};

export const tipos = {
  pedido: "Pedido",
  prazo: "Prazo",
  aprovacao: "Aprovação",
  decisao: "Decisão",
  bloqueio: "Bloqueio",
  reclamacao: "Reclamação",
  mudanca_escopo: "Mudança de escopo",
  risco: "Risco",
  elogio: "Elogio",
};

export const estados = {
  pendente: "A revisar",
  confirmado: "Confirmado",
  resolvido: "Resolvido",
  descartado: "Descartado",
};

export const papeis = {
  cliente: "Cliente",
  stakeholder: "Stakeholder",
  cs_vetor: "CS Vetor",
  operacao_vetor: "Operação Vetor",
  desconhecido: "Desconhecido",
};

export type AcaoPulse = "vincular" | "grupo" | "papel" | "salvar" | "confirmar" | "resolver" | "descartar";
export type SalvarPulse = (acao: AcaoPulse, dados: Record<string, unknown>) => Promise<boolean>;

export async function ler<T>(consulta: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const { data, error } = await consulta;
  if (error) throw error;
  if (data === null) throw new Error("Resposta sem dados.");
  return data;
}

export function useConsulta<T>(carregar: (signal: AbortSignal) => Promise<T>, revisao: number) {
  const [resultado, setResultado] = useState<{
    carregar: typeof carregar;
    revisao: number;
    dados?: T;
    erro?: true;
  }>();

  useEffect(() => {
    const controller = new AbortController();
    carregar(controller.signal).then(
      (dados) => {
        if (!controller.signal.aborted) setResultado({ carregar, revisao, dados });
      },
      () => {
        if (!controller.signal.aborted) {
          setResultado((anterior) => ({
            carregar, revisao, erro: true,
            dados: anterior?.carregar === carregar ? anterior.dados : undefined,
          }));
        }
      },
    );
    return () => controller.abort();
  }, [carregar, revisao]);

  const correspondente = resultado?.carregar === carregar ? resultado : undefined;
  return {
    dados: correspondente?.dados,
    carregando: correspondente?.revisao !== revisao,
    erro: correspondente?.revisao === revisao && correspondente.erro === true,
  };
}

export const campo = "h-10 w-full min-w-0 rounded-md border bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
export const rotulo = "grid min-w-0 gap-1.5 text-sm font-medium";

export function dataHora(valor: string) {
  return new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}
