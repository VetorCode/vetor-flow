import { TriangleAlert } from "lucide-react";
import { dataBr } from "@/lib/contratos";
import { momentoNoFuso } from "@/lib/saudacao";
import { criarClienteServidor } from "@/lib/supabase/server";

/**
 * Avisos internos do cliente que ainda valem (sem data ou com data a partir de hoje).
 * Só avisam: nada fica bloqueado. Mostra também o aprovador final, quando cadastrado.
 */
export async function AvisosDoCliente({ clienteId }: { clienteId: string }) {
  const supabase = await criarClienteServidor();
  const hoje = momentoNoFuso("America/Sao_Paulo").data;
  const [{ data: avisos }, { data: cliente }] = await Promise.all([
    supabase
      .from("cliente_avisos")
      .select("id, titulo, texto, ate")
      .eq("cliente_id", clienteId)
      .is("excluido_em", null)
      .is("encerrado_em", null)
      .or(`ate.is.null,ate.gte.${hoje}`)
      .order("criado_em"),
    supabase
      .from("clientes")
      .select("aprovador_final")
      .eq("id", clienteId)
      .maybeSingle(),
  ]);
  if (!avisos?.length) return null;
  const aprovador = cliente?.aprovador_final as string | null | undefined;
  return (
    <section
      aria-label="Avisos do cliente"
      className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950"
    >
      {avisos.map((a) => (
        <div key={a.id as string} className="flex items-start gap-2.5 text-sm">
          <TriangleAlert
            className="mt-0.5 size-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              {a.titulo as string}
              {a.ate && (
                <span className="ml-2 font-normal text-amber-900/80">
                  até {dataBr(a.ate as string)}
                </span>
              )}
            </p>
            {a.texto && <p className="mt-0.5">{a.texto as string}</p>}
          </div>
        </div>
      ))}
      {aprovador && (
        <p className="pl-6.5 text-xs text-amber-900/80">
          Aprovador final: {aprovador}
        </p>
      )}
    </section>
  );
}
