import { MessageSquareText } from "lucide-react";

/** A legenda do post em destaque, para o cliente ler com atenção antes de aprovar. */
export function LegendaDoPost({ legenda }: { legenda: string | null }) {
  return (
    <section
      aria-label="Legenda do post"
      className="rounded-xl border-2 border-amber-300 bg-amber-50 px-4 py-3"
    >
      <h3 className="flex items-center gap-2 text-sm font-semibold text-amber-900">
        <MessageSquareText className="size-4" aria-hidden="true" />
        Legenda do post
        <span className="ml-auto text-xs font-normal">
          Leia e confira antes de aprovar
        </span>
      </h3>
      {legenda?.trim() ? (
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
          {legenda}
        </p>
      ) : (
        <p className="mt-2 text-sm text-amber-900">
          A legenda ainda não foi preenchida pela agência.
        </p>
      )}
    </section>
  );
}
