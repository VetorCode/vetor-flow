import type { ReactNode } from "react";
import { BotaoPdf } from "@/components/botao-pdf";
import type { DadosApresentacao } from "@/components/apresentacao-proposta";
import { ServicosDaProposta } from "@/components/proposta-servicos";
import { dataBr } from "@/lib/contratos";
import type { BlocoProposta } from "@/lib/propostas";

const VERDE = "#00FF85";
const CIANO = "#00D2FF";

function Rotulo({ children }: { children: ReactNode }) {
  return (
    <p
      className="text-[11px] font-light tracking-[0.4em] uppercase"
      style={{ color: VERDE }}
    >
      {children}
    </p>
  );
}

/** Três traços coloridos que separam as seções (assinatura visual do link). */
function Barra({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`mx-auto flex h-px w-40 ${className}`}
      style={{
        background: `linear-gradient(90deg, transparent, ${CIANO}, ${VERDE}, transparent)`,
      }}
    />
  );
}

function Fundo() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#05080A] print:hidden"
    >
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 80% 60% at 85% 0%, rgba(0,132,119,0.28) 0%, transparent 55%)," +
            "radial-gradient(ellipse 90% 70% at 50% 55%, rgba(11,34,35,0.9) 0%, transparent 70%)," +
            "radial-gradient(ellipse 70% 60% at 8% 100%, rgba(10,37,64,0.55) 0%, transparent 60%)",
        }}
      />
      <div
        className="absolute top-1/4 -left-40 h-[60vh] w-[60vh] rounded-full opacity-20 blur-[120px]"
        style={{
          background: `radial-gradient(circle, ${CIANO} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute -right-48 bottom-0 h-[55vh] w-[55vh] rounded-full opacity-15 blur-[130px]"
        style={{
          background: `radial-gradient(circle, ${VERDE} 0%, transparent 70%)`,
        }}
      />
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(0,210,255,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(0,210,255,0.4) 1px, transparent 1px)",
          backgroundSize: "80px 80px",
          maskImage:
            "radial-gradient(ellipse 70% 60% at 50% 40%, black 0%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 70% 60% at 50% 40%, black 0%, transparent 75%)",
        }}
      />
    </div>
  );
}

/** Parágrafos separados por linha em branco. */
function Paragrafos({
  texto,
  className = "",
}: {
  texto: string;
  className?: string;
}) {
  return (
    <div className={`space-y-5 ${className}`}>
      {texto
        .split(/\n{2,}/)
        .filter((p) => p.trim())
        .map((p, k) => (
          <p key={k} className="whitespace-pre-line">
            {p.trim()}
          </p>
        ))}
    </div>
  );
}

function Bloco({
  b,
  n,
  slug,
}: {
  b: BlocoProposta;
  n: number;
  slug: string | undefined;
}) {
  const destaque = b.tipo === "destaque";
  const diag = b.tipo === "diagnostico";
  return (
    <section className="pv-bloco">
      <div className="text-center">
        <Barra className="mb-12" />
        {b.titulo && <Rotulo>{b.titulo}</Rotulo>}
      </div>
      <div
        className={
          destaque
            ? "mx-auto mt-8 max-w-3xl rounded-2xl border p-8 md:p-12"
            : diag
              ? "mx-auto mt-8 max-w-3xl rounded-2xl border border-white/10 bg-white/[0.025] p-6 md:p-9"
              : "mx-auto mt-8 max-w-2xl text-center"
        }
        style={
          destaque
            ? { borderColor: `${VERDE}40`, background: `${VERDE}0A` }
            : undefined
        }
      >
        {b.corpo && (
          <Paragrafos
            texto={b.corpo}
            className={`text-lg leading-[1.9] font-light text-white/75 ${destaque ? "md:text-2xl" : "md:text-xl"}`}
          />
        )}
        {b.imagens.length > 0 && slug && (
          <div
            className={`mt-8 grid gap-4 ${b.imagens.length === 1 ? "" : "sm:grid-cols-2"}`}
          >
            {b.imagens.map((img, k) => (
              <figure
                key={k}
                className="overflow-hidden rounded-xl border border-white/10 bg-black/30"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/proposta-imagem/${slug}/${n}/${k}`}
                  alt={img.legenda || b.titulo || "Imagem da proposta"}
                  loading="lazy"
                  className="h-auto w-full object-contain"
                />
                {img.legenda && (
                  <figcaption className="px-4 py-3 text-xs font-light text-white/55">
                    {img.legenda}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** A proposta como o cliente a vê no link: escura, com respiro, destaque no investimento. */
export function PropostaVisual({
  d,
  logo,
  slug,
}: {
  d: DadosApresentacao;
  logo: ReactNode;
  slug?: string;
}) {
  return (
    <div className="proposta-visual relative min-h-dvh overflow-x-clip text-white">
      <Fundo />

      <header className="relative flex min-h-[88svh] flex-col items-center justify-center px-6 py-20 text-center">
        <div className="pv-subir mb-14 inline-flex rounded-xl bg-white px-5 py-3">
          {logo}
        </div>
        <div className="pv-subir" style={{ animationDelay: "0.2s" }}>
          <Rotulo>Proposta #{d.numero}</Rotulo>
          <p className="mt-8 text-sm font-light tracking-[0.35em] text-white/40 uppercase md:text-base">
            Preparada para
          </p>
          <h1 className="mt-4 font-heading text-4xl leading-tight font-bold tracking-[0.06em] break-words uppercase sm:text-5xl md:text-7xl">
            {d.destinatario}
          </h1>
          <p className="mx-auto mt-8 max-w-2xl font-heading text-xl font-light text-white/80 md:text-2xl">
            {d.titulo}
          </p>
          {d.validade_ate && (
            <p className="mt-6 text-xs font-light tracking-[0.3em] text-white/40 uppercase">
              Válida até {dataBr(d.validade_ate)}
            </p>
          )}
        </div>
        <div
          aria-hidden="true"
          className="pv-sem-impressao absolute bottom-10 left-1/2 h-10 w-px -translate-x-1/2 opacity-60"
          style={{
            background: `linear-gradient(to bottom, transparent, ${CIANO}, transparent)`,
          }}
        />
      </header>

      <main className="relative mx-auto flex max-w-4xl flex-col gap-24 px-6 pb-24 md:gap-32">
        {d.introducao && (
          <section className="pv-bloco text-center">
            <Barra className="mb-12" />
            <Rotulo>Nossa leitura</Rotulo>
            <p className="mx-auto mt-8 max-w-2xl text-lg leading-[1.9] font-light whitespace-pre-line text-white/75 md:text-xl">
              {d.introducao}
            </p>
          </section>
        )}

        {(d.blocos ?? []).map((b, n) => (
          <Bloco key={n} b={b} n={n} slug={slug} />
        ))}

        <ServicosDaProposta
          itens={d.itens}
          agruparPor={d.agrupar_por ?? "etapa"}
          pagamento={d.pagamento ?? {}}
          condicoes={d.condicoes}
        />
      </main>

      <footer className="relative px-6 py-24 text-center">
        <Barra className="mb-10" />
        <p className="text-[10px] font-light tracking-[0.4em] text-white/35 uppercase">
          {d.agencia}
        </p>
        <BotaoPdf className="pv-sem-impressao mt-8 inline-flex items-center gap-2 rounded-full border border-white/20 px-5 py-2.5 text-sm text-white/80 transition hover:border-white/40 hover:text-white" />
      </footer>
    </div>
  );
}
