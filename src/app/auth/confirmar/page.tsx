import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth-card";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { caminhoSeguro, proximoDaVolta } from "@/lib/texto";
import { confirmarLink } from "./actions";

export const metadata: Metadata = { title: "Confirmar" };

const TEXTOS: Record<string, { titulo: string; texto: string; botao: string; destino?: string }> = {
  signup: { titulo: "Confirmar e-mail", texto: "Clique para confirmar seu e-mail e entrar no Vetor Flow.", botao: "Confirmar e-mail" },
  email: { titulo: "Confirmar e-mail", texto: "Clique para confirmar seu e-mail e entrar no Vetor Flow.", botao: "Confirmar e-mail" },
  magiclink: { titulo: "Entrar no Vetor Flow", texto: "Clique para entrar com o link que você pediu.", botao: "Entrar" },
  recovery: { titulo: "Criar senha nova", texto: "Clique para continuar e escolher sua senha nova.", botao: "Continuar", destino: "/conta/senha" },
  invite: { titulo: "Aceitar convite", texto: "Clique para entrar no Vetor Flow e criar sua senha.", botao: "Aceitar convite", destino: "/conta/senha" },
  email_change: { titulo: "Confirmar novo e-mail", texto: "Clique para confirmar a troca do e-mail da sua conta.", botao: "Confirmar novo e-mail", destino: "/" },
};

export default function ConfirmarPage({ searchParams }: PageProps<"/auth/confirmar">) {
  return (
    <Suspense fallback={<AuthCard titulo="Confirmar"><div className="h-24" /></AuthCard>}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const p = await searchParams;
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const tokenHash = um(p.token_hash);
  const tipo = um(p.type);
  const t = TEXTOS[tipo];

  if (!tokenHash || !t) {
    return (
      <AuthCard titulo="Link incompleto" descricao="Este link não está completo. Peça um novo e-mail ou entre com e-mail e senha.">
        <Link href="/login" className="font-semibold text-primary hover:underline">Ir para o login</Link>
      </AuthCard>
    );
  }

  // destino: fixo para senha/convite; senão, o ?proximo= do endereço de volta (ou do próprio link)
  const destinoFinal = t.destino ?? (um(p.volta) ? proximoDaVolta(um(p.volta)) : caminhoSeguro(um(p.proximo)));

  return (
    <AuthCard titulo={t.titulo} descricao={t.texto}>
      <FormAcao acao={confirmarLink} className="flex flex-col gap-3">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={tipo} />
        <input type="hidden" name="destino" value={destinoFinal} />
        <BotaoEnviar tamanho="default" className="w-full">{t.botao}</BotaoEnviar>
      </FormAcao>
    </AuthCard>
  );
}
