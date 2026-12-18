import type { AgruparPor, BlocoProposta, CobrancaItem } from "@/lib/propostas";

// Tipos e valores iniciais do formulário: ficam fora do arquivo "use client" para as
// páginas (servidor) poderem chamá-los.
export type ItemForm = {
  chave: string;
  titulo: string;
  descricao: string;
  inclui: string; // uma linha por item
  etapa: string;
  grupo: string;
  secoes: { titulo: string; texto: string }[];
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
  lead_id: string | null;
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
  agrupar_por: AgruparPor;
  blocos: BlocoProposta[];
  itens: ItemForm[];
};

// Chave única: o servidor e o navegador geram chaves na mesma tela, então um contador
// repetiria "i1" nos dois lados e o ajuste de um serviço mudaria o outro.
export const novaChave = () => `i${crypto.randomUUID()}`;
export const itemVazio = (): ItemForm => ({
  chave: novaChave(),
  titulo: "",
  descricao: "",
  inclui: "",
  etapa: "",
  grupo: "",
  secoes: [],
  prazo: "",
  incluido: true,
  vinculo: "",
  quantidade: "1",
  periodicidade: "mensal",
  valor: "",
});
