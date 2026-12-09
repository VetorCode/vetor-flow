import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { temPermissao } from "@/lib/permissoes";
import {
  BLOCOS,
  PERFIS,
  ROTULO_PERFIL,
  blocoLigado,
  normalizarBlocos,
} from "@/lib/painel";
import { salvarPainel } from "../actions";

export const metadata: Metadata = { title: "Configurar painel" };

const CAMPOS = [
  {
    nome: "limite_refacoes",
    rotulo: "Alertar refação a partir de",
    ajuda: "rodadas de ajuste na mesma peça",
    padrao: 3,
  },
  {
    nome: "atrasos_criticos",
    rotulo: "Atraso vira crítico com",
    ajuda: "tarefas atrasadas do mesmo cliente",
    padrao: 3,
  },
  {
    nome: "dias_triagem_parada",
    rotulo: "Triagem parada a partir de",
    ajuda: "dias com o pedido sem triar",
    padrao: 2,
  },
  {
    nome: "dias_aprovacao_parada",
    rotulo: "Cliente sem responder a partir de",
    ajuda: "dias esperando uma aprovação",
    padrao: 3,
  },
] as const;

export default async function PainelConfigPage() {
  const { ativo } = await obterSessao();
  if (!ativo) return null;
  const podeEditar = temPermissao(
    ativo.cargo.permissoes,
    "configuracoes.editar",
  );
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("painel_configuracoes")
    .select(
      "limite_refacoes, dias_triagem_parada, dias_aprovacao_parada, atrasos_criticos, blocos",
    )
    .eq("agencia_id", ativo.agencia.id)
    .is("excluido_em", null)
    .maybeSingle();
  const valores = (data ?? {}) as Record<string, number>;
  const blocos = normalizarBlocos(data?.blocos);

  return (
    <>
      <p className="text-sm text-muted-foreground">
        Defina a partir de quando o painel acende um alerta e quais informações
        cada perfil enxerga.
      </p>
      <FormAcao acao={salvarPainel} mostrarOk className="flex flex-col gap-6">
        <section className="rounded-xl border bg-card p-5">
          <h2 className="font-semibold">Limites de alerta</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {CAMPOS.map((c) => (
              <label key={c.nome} className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">{c.rotulo}</span>
                <Input
                  type="number"
                  name={c.nome}
                  min={1}
                  defaultValue={valores[c.nome] ?? c.padrao}
                  disabled={!podeEditar}
                  className="h-9 w-28"
                />
                <span className="text-xs text-muted-foreground">{c.ajuda}</span>
              </label>
            ))}
          </div>
        </section>

        <section className="rounded-xl border bg-card p-5">
          <h2 className="font-semibold">O que cada perfil vê</h2>
          <div className="mt-4 grid gap-5 md:grid-cols-3">
            {PERFIS.map((perfil) => (
              <fieldset key={perfil} className="flex flex-col gap-2.5">
                <legend className="mb-1 text-sm font-semibold">
                  {ROTULO_PERFIL[perfil]}
                </legend>
                {BLOCOS.filter((b) => b.perfis.includes(perfil)).map((b) => (
                  <label
                    key={b.chave}
                    className="flex items-start gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      name={`bloco:${perfil}:${b.chave}`}
                      defaultChecked={blocoLigado(blocos, perfil, b.chave)}
                      disabled={!podeEditar}
                      className="mt-1 size-4"
                    />
                    <span>
                      <span className="font-medium">{b.rotulo}</span>
                      <span className="block text-xs text-muted-foreground">
                        {b.descricao}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>
        </section>

        {podeEditar && (
          <div>
            <BotaoEnviar>Salvar painel</BotaoEnviar>
          </div>
        )}
      </FormAcao>
    </>
  );
}
