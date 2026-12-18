import {
  coresDaImagemDaAssinatura,
  texturasDaAssinatura,
} from "@/lib/assinatura-arte";
import { baixarDoKit, identidadeDaAssinatura } from "@/lib/assinatura-kit";
import {
  destaquesDaAssinatura,
  layoutDaAssinatura,
  modelosDaAssinatura,
} from "@/lib/assinatura-modelo";
import { obterSessao } from "@/lib/sessao";
import { criarClienteServidor } from "@/lib/supabase/server";
import { assinarCaminhos } from "@/lib/supabase/urls-arquivos";
import { FormularioAssinatura } from "../../clientes/[id]/assinaturas/formulario";
import { carregarFila } from "../../clientes/[id]/assinaturas/fila-dados";
import {
  publicarAssinaturaDoCliente,
  retirarAssinaturaDoCliente,
  salvarModeloDoCliente,
} from "./operar-actions";

type Modelo = {
  logo_url: string;
  rodape: string;
  fundo_modelo?: string;
  textura_modelo?: string;
  layout_modelo?: string;
  cor_destaque?: string;
};

/** Tela completa de assinaturas (modelo, pessoa, planilha e fila) para o cliente que a agência liberou. */
export async function AssinaturasOperadasPeloCliente({
  empresa,
  redes,
  site,
  localizacao,
}: {
  empresa: { id: string; nome: string };
  redes: Record<string, unknown>;
  site: string;
  localizacao: string;
}) {
  const { ativo, pessoa } = await obterSessao();
  if (!ativo) return null;
  const agencia = ativo.agencia.id;
  const supabase = await criarClienteServidor();
  const { data } = await supabase
    .from("assinaturas_email")
    .select(
      "logo_url, rodape, fundo_modelo, textura_modelo, layout_modelo, cor_destaque",
    )
    .eq("agencia_id", agencia)
    .eq("cliente_id", empresa.id)
    .is("excluido_em", null)
    .maybeSingle<Modelo>();

  const { logo, icone, cor, cores } = await identidadeDaAssinatura(
    supabase,
    agencia,
    empresa.id,
  );
  const [imagens, imagemLogo, imagemIcone, fila] = await Promise.all([
    assinarCaminhos([logo?.caminho, icone?.caminho]),
    baixarDoKit(supabase, logo?.caminho),
    baixarDoKit(supabase, icone?.caminho),
    carregarFila(supabase, agencia, empresa.id),
  ]);
  const fonte = imagemLogo ?? imagemIcone;
  const [coresDaImagem, texturas] = await Promise.allSettled([
    fonte ? coresDaImagemDaAssinatura(fonte) : Promise.resolve([]),
    imagemIcone
      ? texturasDaAssinatura(imagemIcone, cor)
      : Promise.resolve(null),
  ]);
  const arte = texturas.status === "fulfilled" ? texturas.value : null;
  const coresDoLogo =
    coresDaImagem.status === "fulfilled" ? coresDaImagem.value : [];

  return (
    <FormularioAssinatura
      key={empresa.id}
      papel="cliente"
      clienteOpera
      empresa={empresa.nome}
      redes={redes}
      kit={{
        logo: logo ? imagens.get(logo.caminho) : null,
        icone: icone ? imagens.get(icone.caminho) : null,
        cor,
        variante: logo?.rotulo,
      }}
      ativa
      habilitada
      somentePrevia={false}
      modelos={modelosDaAssinatura(cores, coresDoLogo, data?.fundo_modelo)}
      destaques={destaquesDaAssinatura(
        cores,
        coresDoLogo,
        cor,
        data?.cor_destaque,
      )}
      layoutSalvo={layoutDaAssinatura(data?.layout_modelo)}
      destaqueSalvo={data?.cor_destaque ?? ""}
      fundoSalvo={data?.fundo_modelo ?? "#ffffff"}
      texturaSalva={
        data?.textura_modelo === "contorno" || data?.textura_modelo === "padrao"
          ? data.textura_modelo
          : "nenhuma"
      }
      texturas={
        arte
          ? {
              contorno: `data:image/png;base64,${arte.contorno.toString("base64")}`,
              padrao: `data:image/png;base64,${arte.padrao.toString("base64")}`,
            }
          : null
      }
      texturaIndisponivel={Boolean(icone && !arte)}
      inicial={{
        site,
        logo_url: data?.logo_url ?? "",
        localizacao,
        rodape: data?.rodape ?? "",
      }}
      perfil={{
        nome: pessoa.nome === pessoa.email ? "" : pessoa.nome,
        email: pessoa.email,
      }}
      fila={fila}
      publicar={publicarAssinaturaDoCliente.bind(null, empresa.id)}
      retirar={retirarAssinaturaDoCliente.bind(null, empresa.id)}
      acao={salvarModeloDoCliente.bind(null, empresa.id)}
    />
  );
}
