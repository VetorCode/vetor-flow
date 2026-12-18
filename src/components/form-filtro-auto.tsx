"use client";

import { useRef, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * Formulário de filtros que aplica na hora: mudou o seletor ou a caixinha, a lista já
 * atualiza; no campo de texto espera a pessoa parar de digitar. É um formulário GET comum,
 * então Enter também funciona.
 */
export function FormFiltroAuto({
  action,
  className,
  children,
}: {
  action: string;
  className?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [pendente, iniciar] = useTransition();

  function aplicar() {
    const f = ref.current;
    if (!f) return;
    const p = new URLSearchParams();
    for (const [k, v] of new FormData(f).entries())
      if (typeof v === "string" && v.trim()) p.set(k, v.trim());
    const q = p.toString();
    iniciar(() => router.push(q ? `${action}?${q}` : action));
  }

  return (
    <form
      ref={ref}
      method="get"
      action={action}
      role="search"
      aria-busy={pendente}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        if (espera.current) clearTimeout(espera.current);
        aplicar();
      }}
      onChange={(e) => {
        const alvo = e.target as HTMLElement;
        if (alvo instanceof HTMLInputElement && alvo.type === "text") {
          if (espera.current) clearTimeout(espera.current);
          espera.current = setTimeout(aplicar, 450);
        } else aplicar();
      }}
    >
      {children}
    </form>
  );
}
