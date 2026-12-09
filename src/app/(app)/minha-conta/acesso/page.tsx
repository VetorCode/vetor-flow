import type { Metadata } from "next";
import Link from "next/link";
import { obterSessao } from "@/lib/sessao";
import { SenhaForm } from "@/app/conta/senha/senha-form";

export const metadata: Metadata = { title: "Acesso e senha" };

export default async function AcessoPage() {
  const { pessoa, vinculos } = await obterSessao();
  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Dados de acesso</h2>
        <dl className="mt-3 grid gap-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">E-mail de entrada</dt>
            <dd className="font-medium">{pessoa.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Agências e cargos</dt>
            <dd>
              <ul className="space-y-0.5">
                {vinculos.map((v) => (
                  <li key={v.agencia.id}>
                    <span className="font-medium">{v.agencia.nome}</span>
                    <span className="text-muted-foreground">
                      {" "}
                      · {v.cargo.nome}
                    </span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Criar ou trocar a senha</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">
          Com uma senha você entra direto, sem esperar o link por e-mail.
        </p>
        <SenhaForm />
      </section>

      <section className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold">Esqueceu a senha?</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Mandamos um link para o seu e-mail e você cria uma senha nova.{" "}
          <Link
            href="/recuperar-senha"
            className="font-semibold text-primary hover:underline"
          >
            Enviar link de redefinição
          </Link>
        </p>
      </section>
    </div>
  );
}
