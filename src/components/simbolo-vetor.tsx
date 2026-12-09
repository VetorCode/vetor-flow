import { cn } from "@/lib/utils";

/** Símbolo da Vetor: três barras (azul, petróleo e verde). As barras entram uma a uma. */
export function SimboloVetor({
  className,
  animado = true,
}: {
  className?: string;
  animado?: boolean;
}) {
  const barra = animado ? "vetor-barra" : undefined;
  return (
    <svg
      viewBox="0 0 48 34"
      role="img"
      aria-label="Vetor"
      className={cn("h-7 w-10", className)}
    >
      <rect
        x="0"
        y="0"
        width="48"
        height="8"
        fill="#326898"
        className={barra}
        style={{ animationDelay: "0ms" }}
      />
      <rect
        x="0"
        y="13"
        width="48"
        height="8"
        fill="#26728D"
        className={barra}
        style={{ animationDelay: "110ms" }}
      />
      <rect
        x="0"
        y="26"
        width="48"
        height="8"
        fill="#108976"
        className={barra}
        style={{ animationDelay: "220ms" }}
      />
    </svg>
  );
}
