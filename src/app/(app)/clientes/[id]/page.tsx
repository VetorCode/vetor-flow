import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { LIMITE_LOCALIZACAO, REDES, STATUS_CLIENTE } from "@/lib/clientes";
import { criarAviso, encerrarAviso, salvarCliente } from "../actions";
import { dataBr } from "@/lib/contratos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { carregarCliente, carregarEquipe } from "../dados";

export const metadata: Metadata = { title: "Cliente" };

function Campo({
  id,
  rotulo,
  children,
  className,
}: {
  id: string;
  rotulo: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {rotulo}
      </label>
      {children}
    </div>
  );
}

export default async function DadosClientePage({
  params,
}: PageProps<"/clientes/[id]">) {
  const { id } = await params;
  const { cliente: c, podeEditar, agencia, localizacaoDisponivel } = await carregarCliente(id);
  const equipe = await carregarEquipe(agencia);
  const supabase = await criarClienteServidor();
  const { data: avisosBd } = await supabase
    .from("cliente_avisos")
    .select("id, titulo, texto, ate")
    .eq("cliente_id", c.id)
    .is("excluido_em", null)
    .is("encerrado_em", null)
    .order("criado_em");
  const avisos = (avisosBd ?? []) as {
    id: string;
    titulo: string;
    texto: string | null;
    ate: string | null;
  }[];

  return (
    <div className="flex flex-col gap-6">
      <FormAcao acao={salvarCliente} mostrarOk className="flex flex-col gap-6">
        <input type="hidden" name="id" value={c.id} />
        <fieldset disabled={!podeEditar} className="contents">
          <section
            aria-labelledby="t-dados"
            className="rounded-xl border bg-card p-5"
          >
            <h2 id="t-dados" className="mb-4 text-base font-semibold">
              Dados do cliente
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo id="nome" rotulo="Nome" className="lg:col-span-2">
                <Input id="nome" name="nome" defaultValue={c.nome} required />
              </Campo>
              <Campo id="codigo" rotulo="Código">
                <Input
                  id="codigo"
                  name="codigo"
                  defaultValue={c.codigo ?? ""}
                  maxLength={20}
                />
              </Campo>
              <Campo id="segmento" rotulo="Segmento">
                <Input
                  id="segmento"
                  name="segmento"
                  defaultValue={c.segmento ?? ""}
                />
              </Campo>
              <Campo id="status" rotulo="Situação">
                <select
                  id="status"
                  name="status"
                  defaultValue={c.status}
                  className={seletor}
                >
                  {Object.entries(STATUS_CLIENTE).map(([v, r]) => (
                    <option key={v} value={v}>
                      {r}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo
                id="aprovador_final"
                rotulo="Quem dá a aprovação final"
                className="lg:col-span-2"
              >
                <Input
                  id="aprovador_final"
                  name="aprovador_final"
                  defaultValue={c.aprovador_final ?? ""}
                  maxLength={200}
                  placeholder="Marcus (marketing) e a diretoria"
                />
              </Campo>
              <Campo id="responsavel_id" rotulo="Atendimento responsável">
                <select
                  id="responsavel_id"
                  name="responsavel_id"
                  defaultValue={c.responsavel_id ?? ""}
                  className={seletor}
                >
                  <option value="">Sem responsável</option>
                  {equipe.map((m) => (
                    <option key={m.membro_id} value={m.membro_id}>
                      {m.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="localizacao" rotulo="Localização" className="sm:col-span-full">
                <textarea
                  id="localizacao"
                  name="localizacao"
                  disabled={!localizacaoDisponivel}
                  aria-describedby={!localizacaoDisponivel ? "localizacao-indisponivel" : undefined}
                  rows={3}
                  maxLength={LIMITE_LOCALIZACAO}
                  autoComplete="street-address"
                  defaultValue={c.localizacao ?? ""}
                  className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                />
                {!localizacaoDisponivel && (
                  <p id="localizacao-indisponivel" className="text-sm text-muted-foreground">
                    A localização ficará disponível após a migração do banco.
                  </p>
                )}
              </Campo>
            </div>
          </section>

          <section
            aria-labelledby="t-rodadas"
            className="rounded-xl border bg-card p-5"
          >
            <h2 id="t-rodadas" className="mb-1 text-base font-semibold">
              Rodadas de ajuste
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Quantas vezes o cliente pode pedir ajuste em cada peça. Passou
              disso, a peça fica sinalizada.
            </p>
            <div className="flex flex-wrap items-end gap-6">
              <Campo
                id="rodadas_ajuste"
                rotulo="Rodadas por peça"
                className="w-36"
              >
                <Input
                  id="rodadas_ajuste"
                  name="rodadas_ajuste"
                  type="number"
                  min={0}
                  max={20}
                  defaultValue={c.rodadas_ajuste}
                />
              </Campo>
              <label className="flex h-10 items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="cobra_rodada_extra"
                  defaultChecked={c.cobra_rodada_extra}
                  className="size-4 accent-[var(--primary)]"
                />
                Rodada extra é cobrada (vira excedente)
              </label>
            </div>
          </section>

          <section
            aria-labelledby="t-redes"
            className="rounded-xl border bg-card p-5"
          >
            <h2 id="t-redes" className="mb-4 text-base font-semibold">
              Site e redes
            </h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Campo id="site" rotulo="Site">
                <Input
                  id="site"
                  name="site"
                  defaultValue={c.site ?? ""}
                  placeholder="https://"
                />
              </Campo>
              {REDES.map(([chave, rotulo]) => (
                <Campo key={chave} id={chave} rotulo={rotulo}>
                  <Input
                    id={chave}
                    name={chave}
                    defaultValue={c.redes?.[chave] ?? ""}
                    placeholder="@perfil ou endereço"
                  />
                </Campo>
              ))}
            </div>
          </section>
        </fieldset>
        {podeEditar && (
          <div>
            <BotaoEnviar tamanho="default">Salvar dados</BotaoEnviar>
          </div>
        )}
      </FormAcao>

      <section
        aria-labelledby="t-avisos"
        className="rounded-xl border bg-card p-5"
      >
        <h2 id="t-avisos" className="mb-1 text-base font-semibold">
          Avisos do cliente
        </h2>
        <p className="mb-4 text-sm text-muted-foreground">
          Aparecem no pedido e na Produção deste cliente até a data limite. Só
          avisam: nada fica bloqueado. Exemplo: &quot;Posicionamento ainda não
          validado. Evite mudar a identidade.&quot;
        </p>
        {avisos.length > 0 && (
          <ul className="mb-4 flex flex-col gap-2">
            {avisos.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm"
              >
                <span className="min-w-0 flex-1">
                  <span className="font-medium">{a.titulo}</span>
                  {a.ate && (
                    <span className="ml-2 text-muted-foreground">
                      até {dataBr(a.ate)}
                    </span>
                  )}
                </span>
                {podeEditar && (
                  <FormAcao acao={encerrarAviso} className="flex">
                    <input type="hidden" name="cliente_id" value={c.id} />
                    <input type="hidden" name="id" value={a.id} />
                    <BotaoEnviar variante="outline">Encerrar</BotaoEnviar>
                  </FormAcao>
                )}
              </li>
            ))}
          </ul>
        )}
        {podeEditar && (
          <FormAcao
            acao={criarAviso}
            limparAoSalvar
            mostrarOk
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="cliente_id" value={c.id} />
            <Campo id="aviso-titulo" rotulo="Aviso" className="min-w-64 flex-1">
              <Input
                id="aviso-titulo"
                name="titulo"
                required
                maxLength={120}
                placeholder="Posicionamento ainda não validado"
              />
            </Campo>
            <Campo id="aviso-ate" rotulo="Vale até">
              <Input id="aviso-ate" name="ate" type="date" />
            </Campo>
            <Campo
              id="aviso-texto"
              rotulo="Detalhe (opcional)"
              className="min-w-64 flex-1"
            >
              <Input id="aviso-texto" name="texto" maxLength={600} />
            </Campo>
            <BotaoEnviar>Criar aviso</BotaoEnviar>
          </FormAcao>
        )}
      </section>
    </div>
  );
}
