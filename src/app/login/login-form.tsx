"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CampoSenha } from "@/components/campo-senha";
import { BotaoGoogle } from "@/components/botao-google";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { entrarComSenha, enviarLinkMagico, type EstadoLogin } from "./actions";

type Modo = "senha" | "link";

export function LoginForm({ google = false }: { google?: boolean }) {
  const params = useSearchParams();
  const proximo = params.get("proximo") ?? "/";
  const erroUrl = params.get("erro");
  const [modo, setModo] = useState<Modo>("senha");
  const [estadoSenha, acaoSenha, enviandoSenha] = useActionState<
    EstadoLogin,
    FormData
  >(entrarComSenha, {});
  const [estadoLink, acaoLink, enviandoLink] = useActionState<
    EstadoLogin,
    FormData
  >(enviarLinkMagico, {});

  const estado = modo === "senha" ? estadoSenha : estadoLink;
  const enviando = modo === "senha" ? enviandoSenha : enviandoLink;
  const erro =
    estado.erro ??
    (erroUrl === "google"
      ? "Não foi possível entrar com o Google. Tente de novo ou use o e-mail."
      : erroUrl
        ? "O link expirou ou já foi usado. Peça outro."
        : undefined);

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Forma de entrar"
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        {(
          [
            ["senha", "E-mail e senha"],
            ["link", "Link por e-mail"],
          ] as const
        ).map(([valor, rotulo]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={modo === valor}
            onClick={() => setModo(valor)}
            className={cn(
              "h-9 rounded-md text-sm font-medium text-secondary-foreground transition-colors",
              modo === valor &&
                "bg-card font-semibold text-foreground shadow-xs",
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>

      <form
        action={modo === "senha" ? acaoSenha : acaoLink}
        className="flex flex-col gap-4"
        noValidate
      >
        <input type="hidden" name="proximo" value={proximo} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={estado.email}
            key={`email-${modo}`}
            aria-invalid={!!erro}
          />
        </div>

        {modo === "senha" && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="senha">Senha</Label>
              <Link
                href="/recuperar-senha"
                className="text-xs font-medium text-primary hover:underline"
              >
                Esqueci minha senha
              </Link>
            </div>
            <CampoSenha
              id="senha"
              name="senha"
              autoComplete="current-password"
              required
              aria-invalid={!!erro}
            />
          </div>
        )}

        {erro && (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        )}
        {estado.aviso && (
          <p
            role="status"
            className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
          >
            {estado.aviso}
          </p>
        )}

        <Button type="submit" disabled={enviando} className="w-full">
          {enviando
            ? "Aguarde…"
            : modo === "senha"
              ? "Entrar"
              : "Enviar link de acesso"}
        </Button>
      </form>
      {google && <BotaoGoogle proximo={proximo} />}
    </div>
  );
}
