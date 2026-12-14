import type { Metadata } from "next";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { KitDeMarca } from "@/components/kit-marca/kit-de-marca";
import { Input } from "@/components/ui/input";
import { criarClienteServidor } from "@/lib/supabase/server";
import { salvarMarca } from "../../actions";
import { carregarCliente } from "../../dados";

export const metadata: Metadata = { title: "Marca do cliente" };

const area =
  "min-h-24 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 disabled:opacity-60";

const CAMPOS = [
  [
    "briefing",
    "Briefing de marca",
    "Quem é a marca, para quem fala, o que oferece, diferenciais.",
  ],
  [
    "tom_de_voz",
    "Tom de voz",
    "Como a marca fala: próxima, técnica, bem-humorada… Palavras que usa e evita.",
  ],
  ["missao", "Missão", ""],
  ["visao", "Visão", ""],
  ["valores", "Valores", ""],
  [
    "padroes_visuais",
    "Padrões visuais",
    "Estilo de foto, grafismos, o que pode e o que não pode.",
  ],
] as const;

export default async function MarcaPage({
  params,
}: PageProps<"/clientes/[id]/marca">) {
  const { id } = await params;
  const { cliente, podeEditar } = await carregarCliente(id);
  const supabase = await criarClienteServidor();
  const { data: m } = await supabase
    .from("cliente_marca")
    .select(
      "briefing, tom_de_voz, missao, visao, valores, padroes_visuais, cores, fontes",
    )
    .eq("cliente_id", cliente.id)
    .maybeSingle();
  const marca = (m ?? {}) as Record<string, string | string[] | null>;
  const cores = (marca.cores as string[] | null) ?? [];

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="t-kit" className="flex flex-col gap-3">
        <div>
          <h2 id="t-kit" className="text-base font-semibold">
            Kit de marca
          </h2>
          <p className="text-sm text-muted-foreground">
            Os arquivos de identidade do cliente, no mesmo padrão da agência. Os
            relatórios usam o logo e a cor daqui.
          </p>
        </div>
        <KitDeMarca clienteId={cliente.id} podeEditar={podeEditar} />
      </section>

      <FormAcao acao={salvarMarca} mostrarOk className="flex flex-col gap-6">
        <input type="hidden" name="cliente_id" value={cliente.id} />
        <fieldset disabled={!podeEditar} className="contents">
          <section
            aria-labelledby="t-identidade"
            className="rounded-xl border bg-card p-5"
          >
            <h2 id="t-identidade" className="mb-1 text-base font-semibold">
              Identidade visual
            </h2>
            <p className="mb-4 text-sm text-muted-foreground">
              A equipe consulta aqui antes de criar.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="cores" className="text-sm font-medium">
                  Cores (códigos, separados por vírgula)
                </label>
                <Input
                  id="cores"
                  name="cores"
                  defaultValue={cores.join(", ")}
                  placeholder="#0E7C74, #111827"
                />
                {cores.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-2" aria-hidden="true">
                    {cores.map((cor) => (
                      <span
                        key={cor}
                        className="flex items-center gap-1.5 text-xs text-muted-foreground"
                      >
                        <span
                          className="size-5 rounded border"
                          style={{ background: cor }}
                        />
                        {cor}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="fontes" className="text-sm font-medium">
                  Fontes
                </label>
                <Input
                  id="fontes"
                  name="fontes"
                  defaultValue={(marca.fontes as string) ?? ""}
                  placeholder="Ex.: Montserrat (títulos), Inter (texto)"
                />
              </div>
            </div>
          </section>

          <section
            aria-labelledby="t-plataforma"
            className="rounded-xl border bg-card p-5"
          >
            <h2 id="t-plataforma" className="mb-4 text-base font-semibold">
              Plataforma de marca
            </h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {CAMPOS.map(([nome, rotulo, ajuda]) => (
                <div
                  key={nome}
                  className={`flex flex-col gap-1.5 ${nome === "briefing" || nome === "padroes_visuais" ? "lg:col-span-2" : ""}`}
                >
                  <label htmlFor={nome} className="text-sm font-medium">
                    {rotulo}
                  </label>
                  {ajuda && (
                    <p className="text-xs text-muted-foreground">{ajuda}</p>
                  )}
                  <textarea
                    id={nome}
                    name={nome}
                    defaultValue={(marca[nome] as string) ?? ""}
                    rows={nome === "briefing" ? 6 : 3}
                    className={area}
                  />
                </div>
              ))}
            </div>
          </section>
        </fieldset>
        {podeEditar && (
          <div>
            <BotaoEnviar tamanho="default">Salvar marca</BotaoEnviar>
          </div>
        )}
      </FormAcao>
    </div>
  );
}
