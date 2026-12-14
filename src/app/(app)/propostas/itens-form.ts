import type { CobrancaItem } from "@/lib/propostas";

// Tipos e valores iniciais do formulário: ficam fora do arquivo "use client" para as
// páginas (servidor) poderem chamá-los.
export type ItemForm = {
  chave: string;
  titulo: string;
  descricao: string;
  inclui: string; // uma linha por item
  etapa: string;
  prazo: string;
  incluido: boolean;
  vinculo: string;
  quantidade: string;
  periodicidade: CobrancaItem;
  valor: string;
};

export type DadosForm = {
  id: string | null;
  cliente_id: string | null;
  prospecto: string;
  contato_nome: string;
  contato_email: string;
  contato_telefone: string;
  titulo: string;
  introducao: string;
  condicoes: string;
  validade: string;
  avista: { ativo: boolean; detalhe: string };
  parcelado: { ativo: boolean; parcelas: string; detalhe: string };
  recorrente: { ativo: boolean; detalhe: string };
  itens: ItemForm[];
};

let contador = 0;
export const novaChave = () => `i${++contador}`;
export const itemVazio = (): ItemForm => ({
  chave: novaChave(),
  titulo: "",
  descricao: "",
  inclui: "",
  etapa: "",
  prazo: "",
  incluido: true,
  vinculo: "",
  quantidade: "1",
  periodicidade: "mensal",
  valor: "",
});
