"use client";

import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import type { EstadoAcao } from "@/lib/erros-banco";
import { cn } from "@/lib/utils";

type Acao = (estado: EstadoAcao, form: FormData) => Promise<EstadoAcao>;

/**
 * Formulário ligado a uma Server Action que devolve { erro, ok }.
 * Mostra o erro embaixo e limpa os campos quando dá certo (limparAoSalvar).
 */
export function FormAcao({
  acao,
  children,
  className,
  limparAoSalvar = false,
  mostrarOk = false,
  aoConcluir,
  confirmar,
}: {
  acao: Acao;
  children: React.ReactNode;
  className?: string;
  limparAoSalvar?: boolean;
  mostrarOk?: boolean;
  /** Chamado uma vez quando a ação devolve { ok } (ex.: fechar uma janela). */
  aoConcluir?: () => void;
  /** Pergunta antes de enviar; se a pessoa cancelar, nada é enviado. */
  confirmar?: string;
}) {
  const [estado, formAction] = useActionState<EstadoAcao, FormData>(acao, {});
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.ok && limparAoSalvar) ref.current?.reset();
    if (estado.ok) aoConcluir?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado, limparAoSalvar]);

  return (
    <form
      ref={ref}
      action={formAction}
      className={className}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {children}
      {estado.erro && (
        <p role="alert" className="basis-full text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      {mostrarOk && estado.ok && (
        <p role="status" className="basis-full text-sm text-accent-foreground">
          {estado.ok}
        </p>
      )}
    </form>
  );
}

/** Botão de envio que mostra "Salvando…" enquanto a ação roda. */
export function BotaoEnviar({
  children,
  variante = "default",
  tamanho = "sm",
  className,
  disabled,
  ...props
}: {
  children: React.ReactNode;
  variante?: "default" | "outline" | "ghost" | "destructive" | "secondary";
  tamanho?: "sm" | "default";
  className?: string;
} & Omit<React.ComponentProps<"button">, "type">) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      variant={variante}
      size={tamanho}
      className={cn(className)}
      {...props}
      disabled={pending || disabled}
    >
      {pending ? "Salvando…" : children}
    </Button>
  );
}
