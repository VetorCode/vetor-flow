import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { seletor } from "@/lib/estilos";
import { REDES, STATUS_CLIENTE } from "@/lib/clientes";
import { salvarCliente } from "../actions";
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
  const { cliente: c, podeEditar, agencia } = await carregarCliente(id);
  const equipe = await carregarEquipe(agencia);

  return (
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
  );
}
