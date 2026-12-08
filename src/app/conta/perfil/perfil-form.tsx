"use client";

import { Camera } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { Mensagem } from "@/components/auth-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  formatarCpf,
  formatarTelefone,
  TAMANHO_MAXIMO_FOTO,
  TIPOS_FOTO,
} from "@/lib/perfil";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { iniciais } from "@/lib/texto";
import { salvarPerfil, type EstadoPerfil } from "./actions";

export function PerfilForm({
  pessoaId,
  nome,
  cpf,
  telefone,
  avisosPorEmail,
  fotoUrl,
  primeiro,
  proximo,
}: {
  pessoaId: string;
  nome: string;
  cpf: string;
  telefone: string;
  avisosPorEmail: boolean;
  fotoUrl: string | null;
  primeiro: boolean;
  proximo: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoPerfil, FormData>(
    salvarPerfil,
    {},
  );
  const [nomeAtual, setNomeAtual] = useState(nome);
  const [cpfAtual, setCpfAtual] = useState(formatarCpf(cpf));
  const [telAtual, setTelAtual] = useState(formatarTelefone(telefone));
  const [foto, setFoto] = useState<File | null>(null);
  const [previa, setPrevia] = useState<string | null>(fotoUrl);
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [subindo, setSubindo] = useState(false);

  function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    if (!TIPOS_FOTO.includes(arquivo.type))
      return setErroLocal("Use uma foto JPG, PNG ou WebP.");
    if (arquivo.size > TAMANHO_MAXIMO_FOTO)
      return setErroLocal("A foto passa de 5 MB. Escolha uma menor.");
    setErroLocal(null);
    setFoto(arquivo);
    setPrevia((antiga) => {
      if (antiga?.startsWith("blob:")) URL.revokeObjectURL(antiga);
      return URL.createObjectURL(arquivo);
    });
  }

  // a foto vai direto do navegador para o Storage; a ação só recebe o caminho
  async function enviar(form: FormData) {
    if (form.get("decisao") !== "depois" && foto) {
      setSubindo(true);
      const ext =
        foto.type === "image/png"
          ? "png"
          : foto.type === "image/webp"
            ? "webp"
            : "jpg";
      const caminho = `${pessoaId}/${crypto.randomUUID()}.${ext}`;
      const { error } = await criarClienteNavegador()
        .storage.from("avatares")
        .upload(caminho, foto, { contentType: foto.type });
      setSubindo(false);
      if (error)
        return setErroLocal("Não foi possível enviar a foto. Tente de novo.");
      form.set("avatar", caminho);
      setFoto(null);
    }
    acao(form);
  }

  const ocupado = enviando || subindo;
  return (
    <form action={enviar} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="primeiro" value={primeiro ? "1" : "0"} />
      <input type="hidden" name="proximo" value={proximo} />

      <div className="flex items-center gap-4">
        <div className="relative size-20 shrink-0 overflow-hidden rounded-full bg-blue-100 text-blue-700">
          {previa ? (
            // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage ou prévia local
            <img
              src={previa}
              alt="Sua foto"
              className="size-full object-cover"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-xl font-semibold">
              {iniciais(nomeAtual)}
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label
            htmlFor="foto"
            className="inline-flex h-9 w-fit cursor-pointer items-center gap-2 rounded-md border bg-card px-3 text-sm font-medium hover:bg-muted focus-within:ring-[3px] focus-within:ring-ring/30"
          >
            <Camera className="size-4" />
            {previa ? "Trocar foto" : "Adicionar foto"}
          </label>
          <input
            id="foto"
            type="file"
            accept={TIPOS_FOTO.join(",")}
            onChange={escolher}
            className="sr-only"
          />
          <p className="text-xs text-muted-foreground">
            JPG, PNG ou WebP, até 5 MB.
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="nome">Nome completo</Label>
        <Input
          id="nome"
          name="nome"
          autoComplete="name"
          required
          value={nomeAtual}
          onChange={(e) => setNomeAtual(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="cpf">CPF</Label>
        <Input
          id="cpf"
          name="cpf"
          inputMode="numeric"
          autoComplete="off"
          placeholder="000.000.000-00"
          value={cpfAtual}
          onChange={(e) => setCpfAtual(formatarCpf(e.target.value))}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="telefone">WhatsApp</Label>
        <Input
          id="telefone"
          name="telefone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="(62) 99999-8888"
          value={telAtual}
          onChange={(e) => setTelAtual(formatarTelefone(e.target.value))}
        />
      </div>

      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="avisos_por_email"
          defaultChecked={avisosPorEmail}
          className="mt-0.5 size-4 rounded border-input accent-primary"
        />
        <span>
          Receber avisos por e-mail
          <span className="block text-xs text-muted-foreground">
            Quando chegar a sua vez numa etapa, uma peça voltar ou houver algo
            para aprovar.
          </span>
        </span>
      </label>

      {(erroLocal || estado.erro) && (
        <Mensagem tipo="erro">{erroLocal ?? estado.erro}</Mensagem>
      )}
      {estado.ok && !erroLocal && (
        <Mensagem tipo="aviso">Perfil salvo.</Mensagem>
      )}

      <Button type="submit" disabled={ocupado} className="w-full">
        {ocupado
          ? "Salvando…"
          : primeiro
            ? "Salvar e continuar"
            : "Salvar perfil"}
      </Button>
      {primeiro ? (
        <button
          type="submit"
          name="decisao"
          value="depois"
          disabled={ocupado}
          formNoValidate
          className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline disabled:opacity-50"
        >
          Preencher depois
        </button>
      ) : (
        <Link
          href="/"
          className="text-center text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          Voltar
        </Link>
      )}
    </form>
  );
}
