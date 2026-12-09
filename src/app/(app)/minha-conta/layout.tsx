import { AbasConta } from "./abas";

export default function MinhaContaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <header>
        <h1 className="text-[26px] font-bold tracking-tight">Minha conta</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seus dados, os avisos que você recebe e o acesso à sua conta.
        </p>
      </header>
      <AbasConta />
      <div className="max-w-xl">{children}</div>
    </>
  );
}
