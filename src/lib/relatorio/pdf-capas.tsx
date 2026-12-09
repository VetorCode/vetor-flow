import path from "node:path";
import React from "react";
import { Circle, Image, Page, Svg, Text, View } from "@react-pdf/renderer";
import { misturar, type Paleta } from "./cores";
import { dataHoraLegivel, rotuloDoMes, type Relatorio } from "./index";

/**
 * Capa e contracapa do relatório em PDF: páginas inteiras, pensadas para abrir uma apresentação.
 * Fundo na cor da agência, formas suaves em tom sobre tom, o nome do cliente em grande e a
 * cor do cliente como único ponto de destaque.
 */

export type ImagensCapa = {
  logoAgencia: string | null;
  fundoAgencia?: string;
  logoCliente: string | null;
  fundoCliente?: string;
};

type Props = {
  r: Relatorio;
  horizontal: boolean;
  A: Paleta; // agência (fundo)
  P: Paleta; // cliente (destaque)
  imagens: ImagensCapa;
};

const LOGO_ESCURO = path.join(process.cwd(), "public/marca/vetor-flow.png");
const LOGO_CLARO = path.join(
  process.cwd(),
  "public/marca/vetor-flow-branco.png",
);

const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function periodo(competencia: string) {
  const [a, m] = competencia.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return `01 a ${ultimo} de ${MESES[m - 1]} de ${a}`;
}

function CaixaLogo({
  src,
  fundo,
  largura,
  altura,
}: {
  src: string;
  fundo?: string;
  largura: number;
  altura: number;
}) {
  return (
    <View
      style={{
        width: largura,
        height: altura,
        backgroundColor: fundo,
        borderRadius: 8,
        padding: 7,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não é <img> */}
      <Image
        src={src}
        style={{ width: "100%", height: "100%", objectFit: "contain" }}
      />
    </View>
  );
}

/** Formas em tom sobre tom: dão profundidade sem competir com o texto. */
function Formas({
  L,
  H,
  A,
  P,
  variante,
}: {
  L: number;
  H: number;
  A: Paleta;
  P: Paleta;
  variante: "capa" | "contracapa";
}) {
  const tom = (t: number) => misturar(A.capa, A.sobreCapa, t);
  const capa = variante === "capa";
  const cx = capa ? L * 0.86 : L * 0.9;
  const cy = capa ? H * 0.8 : H * 0.86;
  const raio = Math.min(L, H) * (capa ? 0.62 : 0.5);
  return (
    <View
      style={{ position: "absolute", top: 0, left: 0, width: L, height: H }}
    >
      <Svg width={L} height={H} viewBox={`0 0 ${L} ${H}`}>
        <Circle cx={cx} cy={cy} r={raio} fill={tom(0.07)} />
        <Circle
          cx={cx}
          cy={cy}
          r={raio * 0.72}
          fill="none"
          stroke={tom(0.16)}
          strokeWidth={0.8}
        />
        <Circle cx={cx} cy={cy} r={raio * 0.44} fill={tom(0.07)} />
        <Circle
          cx={cx - raio * 0.72 * 0.72}
          cy={cy - raio * 0.72 * 0.69}
          r={Math.min(L, H) * 0.022}
          fill={P.acento}
        />
      </Svg>
    </View>
  );
}

/** Vertical em A4; horizontal em 16:9 (842 × 474 pt), próprio para tela e projetor. */
export function tamanhoDaPagina(horizontal: boolean): "A4" | [number, number] {
  return horizontal ? [842, 474] : "A4";
}

export function CapaPdf({ r, horizontal, A, P, imagens }: Props) {
  const L = horizontal ? 842 : 595;
  const H = horizontal ? 474 : 841;
  const margem = horizontal ? 56 : 48;
  const cor = A.sobreCapa;
  const [ano, mes] = r.competencia.split("-");
  const tamanhoNome = horizontal ? 46 : 40;
  const caixa = { largura: 132, altura: 54 };

  return (
    <Page
      size={tamanhoDaPagina(horizontal)}
      style={{ backgroundColor: A.capa, fontFamily: "Inter", color: cor }}
    >
      <Formas L={L} H={H} A={A} P={P} variante="capa" />

      {/* numeral do mês, enorme e quase invisível */}
      <Text
        style={{
          position: "absolute",
          right: horizontal ? 36 : 14,
          top: horizontal ? 70 : 150,
          fontSize: horizontal ? 250 : 270,
          fontWeight: 700,
          lineHeight: 1,
          color: misturar(A.capa, cor, 0.06),
        }}
      >
        {mes}
      </Text>

      <View
        style={{
          position: "absolute",
          top: margem,
          left: margem,
          right: margem,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        {imagens.logoAgencia ? (
          <CaixaLogo
            src={imagens.logoAgencia}
            fundo={imagens.fundoAgencia}
            {...caixa}
          />
        ) : (
          <Text style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1.6 }}>
            {(r.agencia ?? "").toUpperCase()}
          </Text>
        )}
        {imagens.logoCliente ? (
          <CaixaLogo
            src={imagens.logoCliente}
            fundo={imagens.fundoCliente}
            {...caixa}
          />
        ) : null}
      </View>

      <View
        style={{
          position: "absolute",
          left: margem,
          top: horizontal ? 200 : 330,
          width: horizontal ? "62%" : "78%",
        }}
      >
        <View
          style={{
            width: 34,
            height: 3,
            backgroundColor: P.acento,
            marginBottom: 16,
          }}
        />
        <Text
          style={{
            fontSize: 9,
            fontWeight: 600,
            letterSpacing: 2.2,
            opacity: 0.85,
          }}
        >
          RELATÓRIO DE RESULTADOS
        </Text>
        <Text
          style={{
            fontSize: tamanhoNome,
            fontWeight: 700,
            lineHeight: 1.05,
            marginTop: 12,
          }}
        >
          {r.cliente.nome}
        </Text>
        <Text
          style={{
            fontSize: 20,
            fontWeight: 400,
            marginTop: 12,
            opacity: 0.92,
          }}
        >
          {rotuloDoMes(r.competencia)}
        </Text>
      </View>

      <View
        style={{
          position: "absolute",
          left: margem,
          right: margem,
          bottom: margem - 8,
          paddingTop: 14,
          borderTopWidth: 0.8,
          borderTopColor: misturar(A.capa, cor, 0.35),
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text style={{ fontSize: 7.5, letterSpacing: 1.4, opacity: 0.7 }}>
            PREPARADO POR
          </Text>
          <Text style={{ fontSize: 11, fontWeight: 600, marginTop: 4 }}>
            {r.agencia ?? "Vetor Flow"}
          </Text>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontSize: 7.5, letterSpacing: 1.4, opacity: 0.7 }}>
            PERÍODO
          </Text>
          <Text style={{ fontSize: 11, fontWeight: 600, marginTop: 4 }}>
            {periodo(`${ano}-${mes}`)}
          </Text>
        </View>
      </View>
    </Page>
  );
}

export function ContracapaPdf({ r, horizontal, A, P, imagens }: Props) {
  const L = horizontal ? 842 : 595;
  const H = horizontal ? 474 : 841;
  const margem = horizontal ? 56 : 48;
  const cor = A.sobreCapa;
  const logoVetorFlow = cor === "#ffffff" ? LOGO_CLARO : LOGO_ESCURO;

  return (
    <Page
      size={tamanhoDaPagina(horizontal)}
      style={{ backgroundColor: A.capa, fontFamily: "Inter", color: cor }}
    >
      <Formas L={L} H={H} A={A} P={P} variante="contracapa" />

      <View
        style={{
          position: "absolute",
          left: margem,
          right: margem,
          top: horizontal ? 190 : 300,
          alignItems: "flex-start",
          gap: 14,
        }}
      >
        {imagens.logoAgencia ? (
          <CaixaLogo
            src={imagens.logoAgencia}
            fundo={imagens.fundoAgencia}
            largura={170}
            altura={70}
          />
        ) : null}
        <View
          style={{
            width: 34,
            height: 3,
            backgroundColor: P.acento,
            marginTop: 6,
          }}
        />
        <Text
          style={{
            fontSize: horizontal ? 40 : 36,
            fontWeight: 700,
            lineHeight: 1.05,
          }}
        >
          Obrigado.
        </Text>
        <Text
          style={{
            fontSize: 11.5,
            lineHeight: 1.5,
            width: horizontal ? "55%" : "75%",
            opacity: 0.9,
          }}
        >
          Este relatório reúne os resultados de {rotuloDoMes(r.competencia)} de{" "}
          {r.cliente.nome}. Estamos à disposição para detalhar qualquer número e
          planejar o próximo mês.
        </Text>
      </View>

      <View
        style={{
          position: "absolute",
          left: margem,
          right: margem,
          bottom: margem - 8,
          paddingTop: 14,
          borderTopWidth: 0.8,
          borderTopColor: misturar(A.capa, cor, 0.35),
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={{ fontSize: 8, opacity: 0.75 }}>
          {r.agencia ?? ""} · Relatório de {rotuloDoMes(r.competencia)} · gerado
          em {dataHoraLegivel(r.gerado_em)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={{ fontSize: 8, opacity: 0.75 }}>Gerado pelo</Text>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não é <img> */}
          <Image src={logoVetorFlow} style={{ height: 11, width: 48 }} />
        </View>
      </View>
    </Page>
  );
}
