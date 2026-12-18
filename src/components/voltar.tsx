"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

/** Última tela visitada antes da atual, guardada só enquanto a aba fica aberta (um link direto não tem). */
const memoria: { atual: string | null; anterior: string | null } = {
  atual: null,
  anterior: null,
};

/** Guarda a tela de onde a pessoa veio, a cada troca de página. Fica uma vez só, no layout. */
export function RastroDeTelas() {
  const caminho = usePathname();
  useEffect(() => {
    const completo = caminho + window.location.search;
    if (memoria.atual !== null && memoria.atual.split("?")[0] !== caminho) {
      memoria.anterior = memoria.atual;
    }
    memoria.atual = completo;
  }, [caminho]);
  return null;
}

/**
 * Seta de voltar: leva para a tela de onde a pessoa veio (ex.: Notificações). Sem tela anterior
 * (link aberto direto), leva para a lista padrão.
 */
export function BotaoVoltar({
  padrao,
  nomePadrao,
}: {
  padrao: string;
  nomePadrao: string;
}) {
  const router = useRouter();
  const caminho = usePathname();
  return (
    <Link
      href={padrao}
      aria-label="Voltar"
      title="Voltar"
      onClick={(e) => {
        const anterior = memoria.anterior;
        if (anterior && anterior.split("?")[0] !== caminho) {
          e.preventDefault();
          router.push(anterior);
        }
      }}
      className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <ArrowLeft className="size-5" />
      <span className="sr-only">{nomePadrao}</span>
    </Link>
  );
}
