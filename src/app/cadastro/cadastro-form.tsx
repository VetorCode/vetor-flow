"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Mensagem } from "@/components/auth-card";
import { BotaoGoogle } from "@/components/botao-google";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CampoSenha } from "@/components/campo-senha";
import { Label } from "@/components/ui/label";
import { SENHA_MINIMA } from "@/lib/senha";
import { criarConta, type EstadoLogin } from "../login/actions";

export function CadastroForm({ google = false }: { google?: boolean }) {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(
    criarConta,
    {},
  );
  const proximo = useSearchParams().get("proximo") ?? "/";

  if (estado.aviso) return <Mensagem tipo="aviso">{estado.aviso}</Mensagem>;

  return (
    <div className="flex flex-col gap-5">
      <form action={acao} className="flex flex-col gap-4" noValidate>
        <input type="hidden" name="proximo" value={proximo} />
        <div className="flex flex-col gap-2">
          <Label htmlFor="nome">Seu nome</Label>
          <Input
            id="nome"
            name="nome"
            autoComplete="name"
            required
            defaultValue={estado.nome}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={estado.email}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="senha">Senha</Label>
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
          {enviando ? "Criando…" : "Criar conta"}
        </Button>
      </form>
      {google && <BotaoGoogle proximo={proximo} />}
    </div>
  );
}
