import { Clapperboard, Palette, Share2, Shapes } from "lucide-react";
import {
  grupoDoTipo,
  ROTULO_TIPO,
  type TipoDoFormato,
  type TipoPeca,
} from "@/lib/tipos-peca";
import { cn } from "@/lib/utils";

const ESTILO: Record<TipoDoFormato, { cor: string; Icone: typeof Share2 }> = {
  social: { cor: "border-sky-200 bg-sky-50 text-sky-900", Icone: Share2 },
  design: {
    cor: "border-violet-200 bg-violet-50 text-violet-900",
    Icone: Palette,
  },
  video: {
    cor: "border-rose-200 bg-rose-50 text-rose-900",
    Icone: Clapperboard,
  },
  outros: { cor: "border-slate-200 bg-slate-50 text-slate-800", Icone: Shapes },
};

/** Tipo da peça em destaque: ícone e cor por grupo (Social Media, Design, Vídeo, Outros). */
export function TipoPecaTag({
  tipo,
  className,
  rotulo,
}: {
  tipo: TipoPeca;
  className?: string;
  /** Texto no lugar do nome padrão do tipo (ex.: "Outro: adesivo"). */
  rotulo?: string;
}) {
  const { cor, Icone } = ESTILO[grupoDoTipo(tipo)];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        cor,
        className,
      )}
    >
      <Icone className="size-3.5" aria-hidden="true" />
      {rotulo ?? ROTULO_TIPO[tipo]}
    </span>
  );
}
