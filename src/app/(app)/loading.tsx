/** Aparece na hora ao trocar de tela, enquanto a nova tela carrega. */
export default function Carregando() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando"
      className="flex flex-col gap-4"
    >
      <div className="h-8 w-56 animate-pulse rounded bg-muted" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
      <div className="mt-2 h-64 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
