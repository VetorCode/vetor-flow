import { trocarEmpresa } from "@/app/(app)/actions";
import type { Empresa } from "@/lib/empresa-ativa";

/** Cliente com mais de uma empresa: escolhe qual delas ver no portal. Aparece abaixo da logo. */
export function TrocaEmpresa({
  empresas,
  ativaId,
  className,
}: {
  empresas: Empresa[];
  ativaId: string | undefined;
  className?: string;
}) {
  if (empresas.length < 2) return null;
  return (
    <form action={trocarEmpresa} className={className}>
      <label
        htmlFor="empresa"
        className="mb-1 block text-xs font-medium text-muted-foreground"
      >
        Empresa
      </label>
      <div className="flex gap-1.5">
        <select
          id="empresa"
          name="empresa"
          defaultValue={ativaId}
          className="h-9 min-w-0 flex-1 rounded-md border bg-card px-2 text-sm"
        >
          {empresas.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="h-9 rounded-md border bg-card px-2.5 text-sm font-medium hover:bg-muted"
        >
          Trocar
        </button>
      </div>
    </form>
  );
}
