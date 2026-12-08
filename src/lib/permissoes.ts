/**
 * Chaves de permissão dos cargos. A mesma lista existe no banco em
 * app.chaves_permissao() (o teste tests/db/acesso.test.ts compara as duas).
 * A agência monta cargos novos combinando estas chaves.
 */
export const PERMISSOES = [
  "pedidos.criar",
  "pedidos.triar",
  "pecas.mover_status",
  "tarefas.concluir_qualquer",
  "versoes.enviar_cliente",
  "clientes.editar",
  "clientes.ver_todos",
  "contratos.ver",
  "contratos.editar",
  "excedente.autorizar",
  "propostas.editar",
  "faturas.ver",
  "configuracoes.editar",
  "membros.gerenciar",
  "relatorios.ver",
] as const;

export type Permissao = (typeof PERMISSOES)[number];

export const ROTULOS_PERMISSAO: Record<Permissao, string> = {
  "pedidos.criar": "Criar pedidos",
  "pedidos.triar": "Triar pedidos",
  "pecas.mover_status": "Mover status de peça por exceção",
  "tarefas.concluir_qualquer": "Concluir tarefa de qualquer cargo",
  "versoes.enviar_cliente": "Enviar versão para o cliente",
  "clientes.editar": "Editar clientes e acessos de cliente",
  "clientes.ver_todos": "Ver todos os clientes (sem isso, só os da própria equipe)",
  "contratos.ver": "Ver contratos",
  "contratos.editar": "Criar e editar contratos",
  "excedente.autorizar": "Autorizar excedente",
  "propostas.editar": "Criar e editar propostas",
  "faturas.ver": "Ver faturas",
  "configuracoes.editar": "Editar configurações da agência",
  "membros.gerenciar": "Gerenciar membros e cargos",
  "relatorios.ver": "Ver relatórios",
};

export function ehPermissao(valor: string): valor is Permissao {
  return (PERMISSOES as readonly string[]).includes(valor);
}

/** Verdadeiro se a lista de permissões do cargo contém a chave pedida. */
export function temPermissao(
  permissoes: readonly string[] | null | undefined,
  chave: Permissao,
): boolean {
  return !!permissoes?.includes(chave);
}
