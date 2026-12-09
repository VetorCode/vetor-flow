import { Info, Lightbulb } from "lucide-react";
import type { Bloco } from "@/lib/ajuda";

/** Desenha os blocos de um artigo da Central de Ajuda. */
export function Blocos({ blocos }: { blocos: Bloco[] }) {
  return (
    <div className="flex flex-col gap-4 text-[15px] leading-relaxed">
      {blocos.map((b, i) => {
        switch (b.t) {
          case "titulo":
            return (
              <h2 key={i} className="mt-3 text-lg font-semibold tracking-tight">
                {b.texto}
              </h2>
            );
          case "p":
            return <p key={i}>{b.texto}</p>;
          case "lista":
            return (
              <ul key={i} className="flex list-disc flex-col gap-1.5 pl-5">
                {b.itens.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            );
          case "passos":
            return (
              <ol key={i} className="flex flex-col gap-3">
                {b.itens.map((t, n) => (
                  <li key={t} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground"
                    >
                      {n + 1}
                    </span>
                    <span className="pt-px">{t}</span>
                  </li>
                ))}
              </ol>
            );
          case "dica":
            return (
              <aside
                key={i}
                className="flex gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900"
              >
                <Lightbulb
                  className="mt-0.5 size-4 shrink-0"
                  aria-hidden="true"
                />
                <p>
                  <strong className="font-semibold">Dica: </strong>
                  {b.texto}
                </p>
              </aside>
            );
          case "aviso":
            return (
              <aside
                key={i}
                className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-900"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <p>
                  <strong className="font-semibold">Atenção: </strong>
                  {b.texto}
                </p>
              </aside>
            );
        }
      })}
    </div>
  );
}
