import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthCard, Mensagem } from "@/components/auth-card";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Button } from "@/components/ui/button";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { aceitarConvite, sairParaConvite } from "./actions";

export const metadata: Metadata = { title: "Convite" };

type Convite = {
  status: "valido" | "outro_email" | "expirado" | "aceito" | "nao_encontrado";
  email?: string;
  agencia?: string;
  cargo?: string;
  tipo?: "equipe" | "cliente";
  cliente?: string | null;
};

export default function ConvitePage({ params }: PageProps<"/convite/[id]">) {
  return (
    <AuthCard titulo="Convite para o Vetor Flow">
      <Suspense fallback={<div className="h-32" aria-busy="true" />}>
        <Conteudo params={params} />
      </Suspense>
    </AuthCard>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { pessoa, perfilCompleto } = await obterSessao(); // sem login, o proxy já mandou para /login?proximo=/convite/...
  const valido = /^[0-9a-f-]{36}$/i.test(id);
  if (valido && !perfilCompleto) redirect(`/conta/perfil?primeiro=1&proximo=${encodeURIComponent(`/convite/${id}`)}`);
  const supabase = await criarClienteServidor();
  const { data } = valido ? await supabase.rpc("ver_convite", { p_convite: id }) : { data: null };
  const c = (data ?? { status: "nao_encontrado" }) as Convite;

  if (c.status === "valido") {
    return (
      <div className="flex flex-col gap-5">
        <p className="text-sm">
          Você foi convidado para <strong>{c.agencia}</strong> como <strong>{c.cargo}</strong>
          {c.cliente && (
            <>
              {" "}do cliente <strong>{c.cliente}</strong>
            </>
          )}
          .
        </p>
        <FormAcao acao={aceitarConvite} className="flex flex-col gap-3">
          <input type="hidden" name="id" value={id} />
          <BotaoEnviar tamanho="default" className="w-full">
            Aceitar convite
          </BotaoEnviar>
        </FormAcao>
        <p className="text-xs text-muted-foreground">Entrando como {pessoa.email}.</p>
      </div>
    );
  }

  if (c.status === "outro_email") {
    return (
      <div className="flex flex-col gap-4">
        <Mensagem tipo="erro">
          Este convite foi enviado para {c.email}, mas você entrou como {pessoa.email}.
        </Mensagem>
        <p className="text-sm text-muted-foreground">
          Saia e entre (ou crie a conta) com o e-mail do convite.
        </p>
        <form action={sairParaConvite}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="outline" className="w-full">
            Sair e entrar com outro e-mail
          </Button>
        </form>
      </div>
    );
  }

  const textos = {
    aceito: "Este convite já foi aceito.",
    expirado: "Este convite expirou. Peça um novo para quem convidou você.",
    nao_encontrado: "Convite não encontrado. Confira o link ou peça um novo.",
  } as const;
  return (
    <div className="flex flex-col gap-4">
      <Mensagem tipo={c.status === "aceito" ? "aviso" : "erro"}>{textos[c.status]}</Mensagem>
      <Button asChild className="w-full">
        <Link href="/">Ir para o Vetor Flow</Link>
      </Button>
    </div>
  );
}
