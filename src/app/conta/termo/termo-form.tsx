"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { aceitarTermo, type EstadoTermo } from "./actions";

export function TermoForm({ proximo }: { proximo: string }) {
  const [estado, acao, enviando] = useActionState<EstadoTermo, FormData>(aceitarTermo, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      <input type="hidden" name="proximo" value={proximo} />
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
        <li>Cada pessoa usa o próprio acesso e não o compartilha.</li>
        <li>Você vê só o que o seu cargo permite; os dados de uma agência não aparecem para outra.</li>
        <li>Guardamos seus dados de cadastro e o registro das ações no sistema, para o serviço funcionar e ser seguro.</li>
        <li>Você pode pedir acesso, correção ou exclusão dos seus dados.</li>
      </ul>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="aceito" className="mt-1 size-4" required />
        <span>
          Li e concordo com os{" "}
          <Link href="/termos" target="_blank" className="font-semibold text-primary hover:underline">
            Termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" target="_blank" className="font-semibold text-primary hover:underline">
            Política de privacidade
          </Link>
          .
        </span>
      </label>
      {estado.erro && (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      <Button type="submit" disabled={enviando}>
        {enviando ? "Registrando…" : "Aceitar e continuar"}
      </Button>
    </form>
  );
}
