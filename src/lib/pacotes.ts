import type { CobrancaItem } from "@/lib/propostas";

/** Um serviço dentro do pacote (valores já prontos para entrar na proposta). */
export type PacoteItem = {
  servico_id: string | null;
  titulo: string;
  descricao: string | null;
  inclui: string[];
  quantidade: number;
  periodicidade: CobrancaItem;
  valor_unitario: number | string;
};

export type Pacote = {
  id: string;
  nome: string;
  descricao: string | null;
  itens: PacoteItem[];
};
