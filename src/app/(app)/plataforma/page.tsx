import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { definirPlanoAgencia, definirStatusAgencia } from "./actions";

export const metadata: Metadata = { title: "Plataforma" };

type Agencia = {
  id: string;
  nome: string;
  slug: string;
  plano: string;
  status: string;
  criado_em: string;
  membros_equipe: number;
  clientes: number;
  pedidos: number;
  dono_nome: string | null;
  dono_email: string | null;
  ultimo_acesso: string | null;
};

const PLANOS = ["interno", "teste", "essencial", "profissional"] as const;
const ROTULO_PLANO: Record<string, string> = {
  interno: "Interno",
  teste: "Teste",
  essencial: "Essencial",
  profissional: "Profissional",
};

const data = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", {
        timeZone: "America/Sao_Paulo",
      })
    : "nunca";

/** Gestão das agências (tenants) da plataforma. Só para administradores da plataforma. */
export default async function PlataformaPage() {
  const { adminPlataforma } = await obterSessao();
  if (!adminPlataforma) notFound();

  const supabase = await criarClienteServidor();
  const { data: lista, error } = await supabase.rpc("admin_listar_agencias");
  if (error) notFound();
  const agencias = (lista ?? []) as Agencia[];
  const suspensas = agencias.filter((a) => a.status !== "ativa").length;

  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Plataforma</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {agencias.length} {agencias.length === 1 ? "agência" : "agências"}
          {suspensas
            ? `, ${suspensas} suspensa${suspensas > 1 ? "s" : ""}`
            : ""}
          . Aqui só aparecem números de cadastro: nenhum conteúdo de cliente,
          pedido ou arquivo.
        </p>
      </header>

      <ul className="flex flex-col gap-3">
        {agencias.map((a) => (
          <li
            key={a.id}
            className="flex flex-col gap-3 rounded-xl border bg-card p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">{a.nome}</h2>
                <p className="text-xs text-muted-foreground">
                  {a.slug} · criada em {data(a.criado_em)}
                </p>
              </div>
              <span
                className={
                  a.status === "ativa"
                    ? "rounded-full bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground"
                    : "rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-medium text-destructive"
                }
              >
                {a.status === "ativa" ? "Ativa" : "Suspensa"}
              </span>
            </div>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
              <Dado rotulo="Equipe" valor={String(a.membros_equipe)} />
              <Dado rotulo="Clientes" valor={String(a.clientes)} />
              <Dado rotulo="Pedidos" valor={String(a.pedidos)} />
              <Dado rotulo="Último acesso" valor={data(a.ultimo_acesso)} />
            </dl>
            <p className="text-sm">
              <span className="text-muted-foreground">Dono: </span>
              {a.dono_nome ?? "—"}
              {a.dono_email ? ` (${a.dono_email})` : ""}
            </p>

            <div className="flex flex-wrap items-end gap-3 border-t pt-3">
              <FormAcao
                acao={definirPlanoAgencia}
                mostrarOk
                className="flex flex-wrap items-end gap-2"
              >
                <input type="hidden" name="agencia" value={a.id} />
                <label className="flex flex-col gap-1 text-xs font-medium">
                  Plano
                  <select
                    name="plano"
                    defaultValue={a.plano}
                    className="h-9 rounded-md border bg-card px-2 text-sm font-normal"
                  >
                    {PLANOS.map((p) => (
                      <option key={p} value={p}>
                        {ROTULO_PLANO[p]}
                      </option>
                    ))}
                  </select>
                </label>
                <BotaoEnviar variante="outline" className="h-9">
                  Salvar plano
                </BotaoEnviar>
              </FormAcao>

              {a.plano !== "interno" &&
                (a.status === "ativa" ? (
                  <details className="rounded-md border px-3 py-1.5">
                    <summary className="cursor-pointer text-sm font-medium text-destructive">
                      Suspender agência…
                    </summary>
                    <FormAcao
                      acao={definirStatusAgencia}
                      mostrarOk
                      className="mt-2 flex flex-col gap-2"
                    >
                      <input type="hidden" name="agencia" value={a.id} />
                      <input type="hidden" name="status" value="suspensa" />
                      <p className="text-xs text-muted-foreground">
                        Todas as pessoas desta agência perdem o acesso na hora,
                        até você reativar. Nada é apagado.
                      </p>
                      <BotaoEnviar
                        variante="destructive"
                        className="h-9 self-start"
                      >
                        Confirmar suspensão
                      </BotaoEnviar>
                    </FormAcao>
                  </details>
                ) : (
                  <FormAcao acao={definirStatusAgencia} mostrarOk>
                    <input type="hidden" name="agencia" value={a.id} />
                    <input type="hidden" name="status" value="ativa" />
                    <BotaoEnviar className="h-9">Reativar agência</BotaoEnviar>
                  </FormAcao>
                ))}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="font-medium">{valor}</dd>
    </div>
  );
}
