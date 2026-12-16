import Link from "next/link";
import { Marca } from "@/components/marca";

/** Moldura das telas de acesso (login, cadastro, senha). */
export function AuthCard({
  titulo,
  descricao,
  children,
  rodape,
}: {
  titulo: string;
  descricao?: React.ReactNode;
  children: React.ReactNode;
  rodape?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Marca largura={180} />
        </div>
        <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
          <h1 className="mb-1 text-xl font-bold tracking-tight">{titulo}</h1>
          {descricao && (
            <p className="mb-6 text-sm text-muted-foreground">{descricao}</p>
          )}
          {children}
        </div>
        {rodape && (
          <div className="mt-6 text-center text-sm text-muted-foreground">
            {rodape}
          </div>
        )}
        <p className="mt-4 text-center text-xs text-muted-foreground">
          <Link href="/termos" className="hover:underline">
            Termos de uso
          </Link>
          {" · "}
          <Link href="/privacidade" className="hover:underline">
            Privacidade
          </Link>
        </p>
      </div>
    </main>
  );
}

export function Mensagem({
  tipo,
  children,
}: {
  tipo: "erro" | "aviso";
  children: React.ReactNode;
}) {
  return tipo === "erro" ? (
    <p role="alert" className="text-sm text-destructive">
      {children}
    </p>
  ) : (
    <p
      role="status"
      className="rounded-md bg-accent px-3 py-2 text-sm text-accent-foreground"
    >
      {children}
    </p>
  );
}
