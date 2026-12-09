"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";

/** Link entre login e cadastro que preserva o ?proximo= (ex.: voltar para um convite). */
export function LinkComRetorno({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const proximo = useSearchParams().get("proximo");
  const destino = proximo
    ? `${href}?proximo=${encodeURIComponent(proximo)}`
    : href;
  return (
    <Link href={destino} className="font-semibold text-primary hover:underline">
      {children}
    </Link>
  );
}

/** Aviso mostrado no login/cadastro quando a pessoa veio de um link de convite. */
export function AvisoConvite() {
  const proximo = useSearchParams().get("proximo") ?? "";
  if (!proximo.startsWith("/convite/")) return null;
  return (
    <p className="mb-5 rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground">
      Você abriu um convite. Entre ou crie sua conta com o mesmo e-mail que
      recebeu o convite.
    </p>
  );
}
