import { iniciais } from "@/lib/texto";
import { cn } from "@/lib/utils";

const TAMANHOS = {
  sm: "size-9 text-xs",
  md: "size-12 text-sm",
  lg: "size-24 text-2xl",
} as const;

/** Foto da pessoa (ou iniciais) com a bolinha de presença: verde online, cinza off-line. */
export function AvatarPessoa({
  nome,
  foto,
  online,
  tamanho = "md",
  className,
}: {
  nome: string;
  foto: string | null;
  /** undefined = sem bolinha */
  online?: boolean;
  tamanho?: keyof typeof TAMANHOS;
  className?: string;
}) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span
        className={cn(
          "flex items-center justify-center overflow-hidden rounded-full bg-muted font-semibold text-muted-foreground",
          TAMANHOS[tamanho],
        )}
      >
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
          <img src={foto} alt="" className="size-full object-cover" />
        ) : (
          iniciais(nome)
        )}
      </span>
      {online !== undefined && (
        <span
          role="img"
          aria-label={online ? "Online" : "Off-line"}
          className={cn(
            "absolute right-0 bottom-0 rounded-full border-2 border-card",
            tamanho === "lg" ? "size-5" : "size-3",
            online ? "bg-emerald-500" : "bg-zinc-400",
          )}
        />
      )}
    </span>
  );
}
