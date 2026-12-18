import "server-only";
import { cache } from "react";
import type { DadosInstitucionais } from "@/lib/assinatura-email";
import { BUCKET_FOTOS_ASSINATURA, caminhoFotoDaAssinatura, urlFotoDaAssinatura } from "@/lib/assinatura-foto";
import { identidadeDaAssinatura } from "@/lib/assinatura-kit";
import { layoutDaAssinatura } from "@/lib/assinatura-modelo";
import { empresaAtiva } from "@/lib/empresa-ativa";
import { obterSessao } from "@/lib/sessao";
import { origemDoSite } from "@/lib/site";
import { criarClienteServidor } from "@/lib/supabase/server";

type ConfiguracaoComFicha = Omit<DadosInstitucionais, "site" | "localizacao"> & {
  id: string;
  fundo_modelo?: string;
  textura_modelo?: string;
  layout_modelo?: string;
  cor_destaque?: string;
  cliente_opera?: boolean;
  clientes: { site: string | null; localizacao: string | null; redes: Record<string, unknown> | null } | null;
};

export const assinaturaDoPortal = cache(async () => {
  const { ativo, pessoa } = await obterSessao();
  if (ativo?.cargo.tipo !== "cliente" || ativo.agencia.status !== "ativa") {
    return { estado: "sem-acesso" } as const;
  }

  const { ativa } = await empresaAtiva();
  if (!ativa) return { estado: "sem-acesso" } as const;

  const supabase = await criarClienteServidor();
  const campos = "id, logo_url, rodape, clientes(site, localizacao, redes)";
  const consultar = (selecao: string) => supabase
    .from("assinaturas_email")
    .select(selecao)
    .eq("agencia_id", ativo.agencia.id)
    .eq("cliente_id", ativa.id)
    .eq("habilitada", true)
    .is("excluido_em", null)
    .maybeSingle()
    .overrideTypes<ConfiguracaoComFicha, { merge: false }>();

  const resultado = await consultar(`${campos}, fundo_modelo, textura_modelo, layout_modelo, cor_destaque, cliente_opera`);
  const { data, error } = resultado.error?.code === "42703" ? await consultar(campos) : resultado;
  if (error) return { estado: "erro", empresa: ativa.nome } as const;
  if (!data) return { estado: "indisponivel", empresa: ativa.nome } as const;
  const { id, clientes: ficha, fundo_modelo, textura_modelo, layout_modelo, cor_destaque, cliente_opera, ...marca } = data;
  const segredo = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const referenciaFoto = { assinatura: id, pessoa: pessoa.id };
  const [{ logo, icone, cor }, origem, objetoFoto] = await Promise.all([
    identidadeDaAssinatura(supabase, ativo.agencia.id, ativa.id),
    origemDoSite(),
    segredo ? supabase.storage.from(BUCKET_FOTOS_ASSINATURA).info(caminhoFotoDaAssinatura(referenciaFoto)) : null,
  ]);
  const basePublica = (logo || icone) && segredo
    ? `${origem}/api/assinatura-logo/${id}`
    : null;
  const foto = segredo && objetoFoto?.data
    ? `${urlFotoDaAssinatura(origem, referenciaFoto, segredo)}?v=${encodeURIComponent(objetoFoto.data.etag ?? objetoFoto.data.lastModified ?? "")}`
    : null;
  return {
    estado: "disponivel",
    clienteOpera: cliente_opera === true,
    marca: { ...marca, site: ficha?.site ?? "", localizacao: ficha?.localizacao ?? "" },
    kit: {
      logo: logo ? basePublica : null,
      icone: icone && basePublica ? `${basePublica}?tipo=icone` : null,
      cor: cor_destaque || cor, layout: layoutDaAssinatura(layout_modelo), origemDosIcones: origem,
      foto, fundoModelo: fundo_modelo,
      textura: icone && basePublica && (textura_modelo === "contorno" || textura_modelo === "padrao")
        ? { url: `${basePublica}?tipo=${textura_modelo}`, repetida: textura_modelo === "padrao" } : null,
    },
    redes: ficha?.redes ?? {},
    empresa: ativa,
    referenciaFoto, origem, fotoDisponivel: Boolean(segredo),
    contexto: `${pessoa.id}:${ativo.agencia.id}:${ativa.id}`,
    nome: pessoa.nome === pessoa.email ? "" : pessoa.nome,
    email: pessoa.email,
  } as const;
});
