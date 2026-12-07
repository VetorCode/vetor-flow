"use client";

import { useActionState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recuperarSenha, type EstadoLogin } from "../login/actions";

export function RecuperarForm() {
  const [estado, acao, enviando] = useActionState<EstadoLogin, FormData>(recuperarSenha, {});
  return (
    <form action={acao} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required defaultValue={estado.email} />
      </div>
      {estado.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado.aviso && <Mensagem tipo="aviso">{estado.aviso}</Mensagem>}
      <Button type="submit" disabled={enviando} className="w-full">
        {enviando ? "Enviando…" : "Enviar link"}
      </Button>
    </form>
  );
}
