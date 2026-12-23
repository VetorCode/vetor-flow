"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { CampoSenha } from "@/components/campo-senha";
import { Label } from "@/components/ui/label";
import { SENHA_MINIMA } from "@/lib/senha";
import { definirSenha, type EstadoSenha } from "./actions";

export function SenhaForm() {
  const [estado, acao, enviando] = useActionState<EstadoSenha, FormData>(
    definirSenha,
    {},
  );

  if (estado.ok) {
    return (
      <div className="flex flex-col gap-4">
        <Mensagem tipo="aviso">
          Senha salva. Da próxima vez, entre com seu e-mail e essa senha.
        </Mensagem>
        <Button asChild className="w-full">
          <Link href="/">Ir para o Vetor Flow</Link>
        </Button>
      </div>
    );
  }

  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="senha">Nova senha</Label>
        <CampoSenha
          id="senha"
          name="senha"
          autoComplete="new-password"
          required
          minLength={SENHA_MINIMA}
          aria-describedby="regra-senha"
        />
        <p id="regra-senha" className="text-xs text-muted-foreground">
          Pelo menos {SENHA_MINIMA} caracteres, com letras e números.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="confirmacao">Repita a senha</Label>
        <CampoSenha
          id="confirmacao"
          name="confirmacao"
          autoComplete="new-password"
          required
        />
      </div>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Button type="submit" disabled={enviando} className="w-full">
        {enviando ? "Salvando…" : "Salvar senha"}
      </Button>
    </form>
  );
}
