"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { criarAgencia, type EstadoCriar } from "./actions";

export function CriarAgenciaForm() {
  const [estado, acao, enviando] = useActionState<EstadoCriar, FormData>(criarAgencia, {});
  return (
    <form action={acao} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="nome">Nome da agência</Label>
        <Input id="nome" name="nome" required minLength={2} maxLength={120} defaultValue={estado.nome} aria-invalid={!!estado.erro} />
      </div>
      {estado.erro && (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      )}
      <Button type="submit" disabled={enviando}>
        {enviando ? "Criando…" : "Criar agência"}
      </Button>
    </form>
  );
}
