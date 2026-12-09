import type { Metadata } from "next";
import Link from "next/link";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { salvarNotificacoes } from "../actions";

export const metadata: Metadata = { title: "Notificações" };

export default async function NotificacoesContaPage() {
  const { pessoa } = await obterSessao();
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("pessoas_dados")
    .select("avisos_por_email")
    .eq("pessoa_id", pessoa.id)
    .maybeSingle();

  return (
    <section className="flex flex-col gap-4 rounded-xl border bg-card p-5">
      <p className="text-sm text-muted-foreground">
        Os avisos sempre aparecem no sino do sistema. Aqui você escolhe se quer
        receber também por e-mail, em{" "}
        <strong className="text-foreground">{pessoa.email}</strong>.
      </p>
      <FormAcao
        acao={salvarNotificacoes}
        mostrarOk
        className="flex flex-col gap-4"
      >
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="avisos_por_email"
            defaultChecked={data?.avisos_por_email !== false}
            className="mt-0.5 size-4 rounded border-input accent-primary"
          />
          <span>
            Receber avisos por e-mail
            <span className="block text-xs text-muted-foreground">
              Quando chegar a sua vez numa etapa, uma peça voltar, houver algo
              para aprovar ou uma data de cliente estiver chegando.
            </span>
          </span>
        </label>
        <div>
          <BotaoEnviar>Salvar</BotaoEnviar>
        </div>
      </FormAcao>
      <p className="text-xs text-muted-foreground">
        Quer ver o que já chegou?{" "}
        <Link
          href="/notificacoes"
          className="underline-offset-4 hover:underline"
        >
          Abrir o sino
        </Link>
      </p>
    </section>
  );
}
