import type { Metadata } from "next";
import { Trash2 } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { criarClienteServidor } from "@/lib/supabase/server";
import { removerContato, salvarContato } from "../../actions";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Contatos do cliente" };

type Contato = {
  id: string;
  nome: string;
  email: string | null;
  telefone: string | null;
  cargo: string | null;
};

function Campos({ c, prefixo }: { c?: Contato; prefixo: string }) {
  return (
    <>
      <div className="flex min-w-40 flex-1 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-nome`}
          className="text-xs text-muted-foreground"
        >
          Nome
        </label>
        <Input
          id={`${prefixo}-nome`}
          name="nome"
          defaultValue={c?.nome}
          required
          className="h-9"
        />
      </div>
      <div className="flex w-36 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-cargo`}
          className="text-xs text-muted-foreground"
        >
          Cargo
        </label>
        <Input
          id={`${prefixo}-cargo`}
          name="cargo"
          defaultValue={c?.cargo ?? ""}
          placeholder="Marketing"
          className="h-9"
        />
      </div>
      <div className="flex min-w-48 flex-1 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-email`}
          className="text-xs text-muted-foreground"
        >
          E-mail
        </label>
        <Input
          id={`${prefixo}-email`}
          name="email"
          type="email"
          defaultValue={c?.email ?? ""}
          className="h-9"
        />
      </div>
      <div className="flex w-40 flex-col gap-1">
        <label
          htmlFor={`${prefixo}-tel`}
          className="text-xs text-muted-foreground"
        >
          Telefone
        </label>
        <Input
          id={`${prefixo}-tel`}
          name="telefone"
          defaultValue={c?.telefone ?? ""}
          placeholder="(00) 00000-0000"
          className="h-9"
        />
      </div>
    </>
  );
}

export default async function ContatosPage({
  params,
}: PageProps<"/clientes/[id]/contatos">) {
  const { id } = await params;
  const { cliente, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("contatos")
    .select("id, nome, email, telefone, cargo")
    .eq("cliente_id", cliente.id)
    .is("excluido_em", null)
    .order("nome");
  const contatos = (data ?? []) as Contato[];

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Pessoas do cliente com quem a agência fala. Para dar login no portal,
        use a aba Acesso ao portal.
      </p>
      <section
        aria-label="Contatos"
        className="overflow-hidden rounded-xl border bg-card"
      >
        <ul>
          {contatos.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-end gap-2 border-b px-5 py-3 last:border-0"
            >
              {podeEditar ? (
                <>
                  <FormAcao
                    acao={salvarContato}
                    className="flex min-w-0 flex-1 flex-wrap items-end gap-2"
                  >
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={c.id} />
                    <Campos c={c} prefixo={c.id} />
                    <BotaoEnviar variante="outline" className="h-9">
                      Salvar
                    </BotaoEnviar>
                  </FormAcao>
                  <FormAcao acao={removerContato}>
                    <input type="hidden" name="cliente_id" value={cliente.id} />
                    <input type="hidden" name="id" value={c.id} />
                    <button
                      type="submit"
                      aria-label={`Remover ${c.nome}`}
                      className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-destructive"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </FormAcao>
                </>
              ) : (
                <div className="flex flex-1 flex-wrap gap-x-4 gap-y-1 text-sm">
                  <span className="font-medium">{c.nome}</span>
                  {c.cargo && (
                    <span className="text-muted-foreground">{c.cargo}</span>
                  )}
                  {c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}
                  {c.telefone && (
                    <span className="text-muted-foreground">{c.telefone}</span>
                  )}
                </div>
              )}
            </li>
          ))}
          {!contatos.length && (
            <li className="px-5 py-6 text-sm text-muted-foreground">
              Nenhum contato ainda.
            </li>
          )}
        </ul>
        {podeEditar && (
          <FormAcao
            acao={salvarContato}
            limparAoSalvar
            className="flex flex-wrap items-end gap-2 border-t bg-muted/40 px-5 py-3"
          >
            <input type="hidden" name="cliente_id" value={cliente.id} />
            <Campos prefixo="novo" />
            <BotaoEnviar className="h-9">Adicionar contato</BotaoEnviar>
          </FormAcao>
        )}
      </section>
    </>
  );
}
