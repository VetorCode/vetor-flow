import Link from "next/link";

/** Página não encontrada: texto em português e um caminho de volta (antes aparecia o 404 padrão em inglês). */
export default function NaoEncontrada() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <h1 className="text-2xl font-bold tracking-tight">
        Página não encontrada
      </h1>
      <p className="text-sm text-muted-foreground">
        O endereço não existe ou você não tem acesso a ele. Volte ao início e
        siga pelo menu.
      </p>
      <Link
        href="/"
        className="mt-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
      >
        Ir para o início
      </Link>
    </main>
  );
}
