import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo do Vetor Flow. Versão escura para fundo claro; a branca entra no tema escuro.
 * Arquivos em public/marca. Quando cada agência tiver a própria marca, o logo dela
 * aparece na barra lateral e este fica no login e no rodapé.
 */
export function Marca({
  className,
  largura = 150,
}: {
  className?: string;
  largura?: number;
}) {
  const altura = Math.round((largura * 147) / 640);
  return (
    <span className={cn("inline-flex", className)}>
      <Image
        src="/marca/vetor-flow.png"
        alt="Vetor Flow"
        width={largura}
        height={altura}
        priority
        className="dark:hidden"
      />
      <Image
        src="/marca/vetor-flow-branco.png"
        alt="Vetor Flow"
        width={largura}
        height={altura}
        priority
        className="hidden dark:block"
      />
    </span>
  );
}
