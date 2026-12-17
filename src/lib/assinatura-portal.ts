import "server-only";
import { cache } from "react";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";

export const assinaturaDoPortal = cache(async () => {
  const { ativo, pessoa } = await obterSessao();
  if (ativo?.cargo.tipo !== "cliente" || ativo.agencia.status !== "ativa") {
    return { estado: "sem-acesso" } as const;
  }

  const { ativa } = await empresaAtiva();
  if (!ativa) return { estado: "sem-acesso" } as const;

  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("assinaturas_email")
    .select("site, logo_url, localizacao, rodape, clientes(redes)")
    .eq("agencia_id", ativo.agencia.id)
    .eq("cliente_id", ativa.id)
    .eq("habilitada", true)
    .is("excluido_em", null)
    .maybeSingle();

  if (error) return { estado: "erro", empresa: ativa.nome } as const;
  if (!data) return { estado: "indisponivel", empresa: ativa.nome } as const;
  const { clientes, ...marca } = data;
  return {
    estado: "disponivel",
    marca,
    redes: (clientes as { redes?: Record<string, unknown> } | null)?.redes ?? {},
    empresa: ativa,
    contexto: `${pessoa.id}:${ativo.agencia.id}:${ativa.id}`,
    nome: pessoa.nome === pessoa.email ? "" : pessoa.nome,
    email: pessoa.email,
  } as const;
});
