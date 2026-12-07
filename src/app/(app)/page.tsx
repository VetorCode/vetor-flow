import type { Metadata } from "next";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obterSessao } from "@/lib/sessao";

export const metadata: Metadata = { title: "Minha semana" };

const RESUMO = [
  { rotulo: "Atrasadas", cor: "text-destructive" },
  { rotulo: "Para hoje", cor: "" },
  { rotulo: "Esperando o cliente", cor: "text-warning" },
  { rotulo: "Menções novas", cor: "" },
];

function saudacao(hora: number) {
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

export default async function MinhaSemana() {
  const { pessoa, ativo } = await obterSessao();
  const agora = new Date();
  const hora = Number(
    new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(agora),
  );
  const data = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "America/Sao_Paulo",
  }).format(agora);
  const primeiroNome = pessoa.nome.split(" ")[0];

  if (ativo?.cargo.tipo === "cliente") {
    return (
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground first-letter:uppercase">{data}</p>
        <h1 className="text-2xl font-bold tracking-tight">Olá, {primeiroNome}</h1>
        <p className="mt-2 text-muted-foreground">
          O portal de {ativo.agencia.nome} está em preparação. Em breve você acompanha pedidos e aprova peças por aqui.
        </p>
      </header>
    );
  }

  return (
    <>
      <header>
        <p className="mb-1 text-[13px] text-muted-foreground first-letter:uppercase">{data}</p>
        <h1 className="text-[26px] font-bold tracking-tight">
          {saudacao(hora)}, {primeiroNome}
        </h1>
      </header>

      <section aria-label="Resumo" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {RESUMO.map((r) => (
          <div key={r.rotulo} className="rounded-xl border bg-card p-4">
            <div className="text-[13px] text-muted-foreground">{r.rotulo}</div>
            <div className={`mt-1.5 text-[28px] font-bold ${r.cor}`}>0</div>
          </div>
        ))}
      </section>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <Card className="lg:flex-[2]">
          <CardHeader>
            <CardTitle>Minhas tarefas</CardTitle>
            <CardDescription>
              Nada por aqui ainda. As tarefas aparecem quando os primeiros pedidos forem criados (fase 1).
            </CardDescription>
          </CardHeader>
        </Card>
        <Card className="lg:flex-1">
          <CardHeader>
            <CardTitle>Seu acesso</CardTitle>
            <CardDescription>
              {ativo ? (
                <>
                  {ativo.cargo.nome} em <strong className="text-foreground">{ativo.agencia.nome}</strong>.{" "}
                  {ativo.cargo.permissoes.length
                    ? `${ativo.cargo.permissoes.length} permissões no cargo.`
                    : "Seu cargo conclui as tarefas da sua função."}
                </>
              ) : (
                "Nenhuma agência ativa."
              )}
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    </>
  );
}
