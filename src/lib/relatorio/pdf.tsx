import path from "node:path";
import React, { type ComponentProps } from "react";
import {
  Document,
  Image,
  Font,
  Page,
  Path,
  Line,
  StyleSheet,
  Svg,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import {
  dataHoraLegivel,
  decimal,
  destaques,
  escalaDoEixo,
  mesCurto,
  numero,
  porcento,
  rotuloDoMes,
  segmentosDoMes,
  situacaoDaFranquia,
  variacaoDoMes,
  type Relatorio,
} from "./index";
import { paletaDoCliente, type Paleta } from "./cores";
import { CapaPdf, ContracapaPdf } from "./pdf-capas";

/**
 * PDF do relatório. A mesma informação da tela, diagramada para papel A4,
 * em pé (vertical) ou deitado (horizontal). Só roda no servidor.
 */

type MarcaPdf = {
  paleta: Paleta;
  logo: string | null;
  icone?: string | null;
  fundoLogo?: string;
  fundoIcone?: string;
};
export type IdentidadePdf = { cliente: MarcaPdf; agencia: MarcaPdf };

export type FormatoPdf = "vertical" | "horizontal";

const COR = {
  marca: "#0e7c74",
  marcaEscura: "#0a5c56",
  marcaClara: "#e6f4f2",
  texto: "#111827",
  suave: "#6b7280",
  linha: "#e5e7eb",
  fundo: "#f7f8fa",
  grave: "#dc3c3d",
  aviso: "#fbb315",
  bom: "#0aac23",
  serie: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"],
};

let fontesRegistradas = false;
function registrarFontes() {
  if (fontesRegistradas) return;
  const pasta = path.join(
    process.cwd(),
    "node_modules/@fontsource/inter/files",
  );
  const arq = (peso: number) =>
    path.join(pasta, `inter-latin-${peso}-normal.woff`);
  Font.register({
    family: "Inter",
    fonts: [
      { src: arq(400), fontWeight: 400 },
      { src: arq(500), fontWeight: 500 },
      { src: arq(600), fontWeight: 600 },
      { src: arq(700), fontWeight: 700 },
    ],
  });
  // sem hifenização automática: palavra em português nunca é quebrada no meio
  Font.registerHyphenationCallback((palavra) => [palavra]);
  fontesRegistradas = true;
}

const LOGO_VETOR_FLOW = path.join(process.cwd(), "public/marca/vetor-flow.png");

const s = StyleSheet.create({
  pagina: {
    fontFamily: "Inter",
    fontSize: 9.5,
    color: COR.texto,
    paddingBottom: 50,
    paddingTop: 50,
    backgroundColor: "#ffffff",
  },
  capa: {
    marginTop: -28,
    color: "#ffffff",
    paddingHorizontal: 36,
    paddingTop: 24,
    paddingBottom: 20,
  },
  sobretitulo: {
    fontSize: 8.5,
    fontWeight: 600,
    letterSpacing: 1.4,
    opacity: 0.85,
  },
  titulo: { fontSize: 26, fontWeight: 700, marginTop: 6 },
  mes: { fontSize: 13, marginTop: 3, opacity: 0.92 },
  corpo: { paddingHorizontal: 36, gap: 14 },
  cabecalho: {
    position: "absolute",
    top: 20,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
    letterSpacing: 1.1,
    color: COR.suave,
    borderBottomWidth: 0.6,
    borderBottomColor: COR.linha,
    paddingBottom: 7,
  },
  hero: {
    borderRadius: 10,
    padding: 16,
    justifyContent: "flex-end",
    color: "#ffffff",
  },
  heroRotulo: {
    fontSize: 7.5,
    fontWeight: 600,
    letterSpacing: 1.4,
    color: "#ffffff",
    opacity: 0.9,
  },
  heroNumero: {
    fontSize: 58,
    fontWeight: 700,
    lineHeight: 1.05,
    color: "#ffffff",
    marginTop: 4,
  },
  heroDetalhe: { fontSize: 8.5, color: "#ffffff", opacity: 0.92 },
  cartao: {
    backgroundColor: COR.fundo,
    borderRadius: 10,
    padding: 16,
    gap: 8,
  },
  cartaoTitulo: { fontSize: 10.5, fontWeight: 600 },
  cartaoSub: { fontSize: 8, color: COR.suave, marginTop: -4 },
  linha: { flexDirection: "row", gap: 12 },
  resumo: {
    borderRadius: 8,
    padding: 14,
    gap: 5,
  },
  bullet: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  ponto: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 4,
  },
  tile: {
    flex: 1,
    backgroundColor: COR.fundo,
    borderTopWidth: 3,
    borderRadius: 6,
    padding: 12,
    gap: 3,
  },
  tileRotulo: { fontSize: 8, color: COR.suave },
  tileValor: { fontSize: 22, fontWeight: 600 },
  tileDetalhe: { fontSize: 7.5, color: COR.suave },
  rodape: {
    position: "absolute",
    bottom: 18,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.5,
    color: COR.suave,
    borderTopWidth: 1,
    borderTopColor: COR.linha,
    paddingTop: 7,
  },
});

function Tile({
  rotulo,
  valor,
  detalhe,
  cor,
}: {
  rotulo: string;
  valor: string;
  detalhe?: string;
  cor: string;
}) {
  return (
    <View style={[s.tile, { borderTopColor: cor }]} wrap={false}>
      <Text style={s.tileRotulo}>{rotulo}</Text>
      <Text style={s.tileValor}>{valor}</Text>
      {detalhe ? <Text style={s.tileDetalhe}>{detalhe}</Text> : null}
    </View>
  );
}

/** Título de seção: número pequeno na cor do cliente, título e uma linha fina. */
function Secao({ n, titulo, P }: { n: string; titulo: string; P: Paleta }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        marginTop: 8,
      }}
      minPresenceAhead={120}
      wrap={false}
    >
      <Text
        style={{
          fontSize: 9,
          fontWeight: 700,
          letterSpacing: 1,
          color: P.acento,
        }}
      >
        {n}
      </Text>
      <Text style={{ fontSize: 14, fontWeight: 700 }}>{titulo}</Text>
      <View style={{ flex: 1, height: 0.6, backgroundColor: COR.linha }} />
    </View>
  );
}

function Cartao({
  titulo,
  sub,
  children,
  estilo,
}: {
  titulo: string;
  sub?: string;
  children: React.ReactNode;
  estilo?: ComponentProps<typeof View>["style"];
}) {
  return (
    <View style={[s.cartao, estilo ?? {}]} wrap={false}>
      <Text style={s.cartaoTitulo}>{titulo}</Text>
      {sub ? <Text style={s.cartaoSub}>{sub}</Text> : null}
      {children}
    </View>
  );
}

function Colunas({
  dados,
  atual,
  largura,
  P,
}: {
  P: Paleta;
  dados: Relatorio["evolucao"];
  atual: string;
  largura: number;
}) {
  const H = 130;
  const L = 22;
  const T = 16;
  const B = 18;
  const { topo, marcas } = escalaDoEixo(
    Math.max(...dados.map((d) => d.total), 0),
  );
  const faixa = (largura - L) / dados.length;
  const larg = Math.min(22, faixa * 0.5);
  const y = (v: number) => T + (H - T - B) * (1 - v / topo);
  // Textos ficam por cima do SVG: o SVG do PDF não tipa tamanho de fonte.
  const rotulo = (
    chave: string,
    esquerda: number,
    topoPx: number,
    largBox: number,
    texto: string,
    estilo: object,
  ) => (
    <Text
      key={chave}
      style={{
        position: "absolute",
        left: esquerda,
        top: topoPx,
        width: largBox,
        textAlign: "center",
        ...estilo,
      }}
    >
      {texto}
    </Text>
  );
  return (
    <View style={{ width: largura, height: H, position: "relative" }}>
      <Svg width={largura} height={H} viewBox={`0 0 ${largura} ${H}`}>
        {marcas.map((m) => (
          <Line
            key={m}
            x1={L}
            x2={largura}
            y1={y(m)}
            y2={y(m)}
            stroke={COR.linha}
            strokeWidth={0.6}
          />
        ))}
        {dados.map((d) => {
          if (d.total <= 0) return null;
          const i = dados.indexOf(d);
          const x = L + faixa * i + (faixa - larg) / 2;
          const alto = Math.max((H - T - B) * (d.total / topo), 1.5);
          const r = Math.min(3, alto);
          const base = y(0);
          const topoY = base - alto;
          return (
            <Path
              key={d.competencia}
              d={`M${x},${base} L${x},${topoY + r} Q${x},${topoY} ${x + r},${topoY} L${x + larg - r},${topoY} Q${x + larg},${topoY} ${x + larg},${topoY + r} L${x + larg},${base} Z`}
              fill={P.acento}
              fillOpacity={d.competencia === atual ? 1 : 0.38}
            />
          );
        })}
      </Svg>
      {marcas.map((m) =>
        rotulo(`t${m}`, 0, y(m) - 4, L - 4, String(m), {
          fontSize: 7,
          color: COR.suave,
          textAlign: "right",
        }),
      )}
      {dados.map((d, i) => {
        const x = L + faixa * i;
        const ehAtual = d.competencia === atual;
        const alto = (H - T - B) * (d.total / topo);
        return (
          <React.Fragment key={d.competencia}>
            {ehAtual && d.total > 0
              ? rotulo(
                  `v${d.competencia}`,
                  x,
                  y(0) - alto - 13,
                  faixa,
                  numero(d.total),
                  { fontSize: 9, fontWeight: 600 },
                )
              : null}
            {rotulo(
              `m${d.competencia}`,
              x,
              H - 13,
              faixa,
              mesCurto(d.competencia),
              {
                fontSize: 7.5,
                color: ehAtual ? COR.texto : COR.suave,
              },
            )}
          </React.Fragment>
        );
      })}
    </View>
  );
}

function Segmentada({
  partes,
}: {
  partes: { chave: string; rotulo: string; valor: number; cor: string }[];
}) {
  const total = partes.reduce((a, p) => a + p.valor, 0);
  if (!total) return null;
  return (
    <View style={{ gap: 7 }}>
      <View style={{ flexDirection: "row", height: 20, gap: 1.5 }}>
        {partes.map((p) => {
          const pct = (p.valor / total) * 100;
          return (
            <View
              key={p.chave}
              style={{
                width: `${pct}%`,
                backgroundColor: p.cor,
                borderRadius: 3,
                justifyContent: "center",
                paddingLeft: 6,
              }}
            >
              {pct >= 12 ? (
                <Text
                  style={{ color: "#ffffff", fontSize: 8.5, fontWeight: 600 }}
                >
                  {numero(p.valor)}
                </Text>
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {partes.map((p) => (
          <View
            key={p.chave}
            style={{ flexDirection: "row", alignItems: "center", gap: 4 }}
          >
            <View
              style={{
                width: 7,
                height: 7,
                borderRadius: 1.5,
                backgroundColor: p.cor,
              }}
            />
            <Text style={{ fontSize: 8 }}>
              {p.rotulo}{" "}
              <Text style={{ fontWeight: 600 }}>{numero(p.valor)}</Text>
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function Barras({
  itens,
  P,
}: {
  itens: { rotulo: string; valor: number }[];
  P: Paleta;
}) {
  const maior = Math.max(...itens.map((i) => i.valor), 1);
  return (
    <View style={{ gap: 7 }}>
      {itens.map((i) => (
        <View
          key={i.rotulo}
          style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
        >
          <Text style={{ width: 110, fontSize: 8.5 }}>{i.rotulo}</Text>
          <View
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 5,
            }}
          >
            <View
              style={{
                width: `${Math.max((i.valor / maior) * 82, 2)}%`,
                height: 8,
                backgroundColor: P.acento,
                borderTopRightRadius: 3,
                borderBottomRightRadius: 3,
              }}
            />
            <Text style={{ fontSize: 8.5, fontWeight: 600 }}>
              {numero(i.valor)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function Medidor({
  P,
  rotulo,
  usado,
  total,
  excedente,
}: {
  P: Paleta;
  rotulo: string;
  usado: number;
  total: number;
  excedente: number;
}) {
  const situacao = situacaoDaFranquia({ contratado: total, usado, excedente });
  const cor =
    situacao === "excedeu"
      ? COR.grave
      : situacao === "atencao"
        ? COR.aviso
        : P.acento;
  const pct = total > 0 ? Math.min((usado / total) * 100, 100) : 0;
  const nota =
    situacao === "excedeu"
      ? "Passou do contratado"
      : situacao === "atencao"
        ? "Perto do limite"
        : "Dentro do contratado";
  return (
    <View style={{ gap: 3, width: "100%" }} wrap={false}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ fontSize: 8.5 }}>{rotulo}</Text>
        <Text style={{ fontSize: 8.5 }}>
          <Text style={{ fontWeight: 600 }}>{numero(usado)}</Text> de{" "}
          {numero(total)}
        </Text>
      </View>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: P.suave }}>
        <View
          style={{
            width: `${pct}%`,
            height: 6,
            borderRadius: 3,
            backgroundColor: cor,
          }}
        />
      </View>
      <Text style={{ fontSize: 7.5, color: COR.suave }}>{nota}</Text>
    </View>
  );
}

function dataCurta(iso: string | null) {
  if (!iso) return "sem prazo";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

export function RelatorioPdf({
  r,
  formato,
  identidade,
}: {
  r: Relatorio;
  formato: FormatoPdf;
  identidade?: IdentidadePdf;
}) {
  const P = identidade?.cliente.paleta ?? paletaDoCliente([]);
  const logo = identidade?.cliente.logo ?? null;
  const A = identidade?.agencia.paleta ?? paletaDoCliente([]);
  const iconeAgencia = identidade?.agencia.icone ?? null;
  const logoAgencia = identidade?.agencia.logo ?? null;
  // sem logo, o ícone da agência ocupa o lugar
  const imagemAgencia = logoAgencia ?? iconeAgencia;
  const cru = logoAgencia
    ? identidade?.agencia.fundoLogo
    : identidade?.agencia.fundoIcone;
  const fundoAgencia = !cru || cru === "transparent" ? undefined : cru;
  const crc = identidade?.cliente.fundoLogo;
  const fundoCliente = !crc || crc === "transparent" ? undefined : crc;
  const imagensCapa = {
    logoAgencia: imagemAgencia,
    fundoAgencia,
    logoCliente: logo,
    fundoCliente,
  };
  const horizontal = formato === "horizontal";
  const larguraPagina = horizontal ? 842 : 595;
  const util = larguraPagina - 72;
  const t = r.totais;
  const v = variacaoDoMes(r);
  const pctAprov = porcento(t.aprovadas, t.total);
  const pctPrimeira = porcento(t.aprovadas_sem_ajuste, t.aprovadas);
  const segmentos = segmentosDoMes(t).map((x) => ({
    ...x,
    cor: COR.serie[x.cor - 1],
  }));
  const marcas = r.por_marca.map((m, i) => ({
    chave: m.marca,
    rotulo: m.marca,
    valor: m.total,
    cor: COR.serie[Math.min(i, 4)],
  }));
  const gap = 12;
  const larguraGrafico = horizontal ? util * 0.58 - 28 : util - 28;
  const geradoEm = dataHoraLegivel(r.gerado_em);

  return (
    <Document
      title={`Relatório ${rotuloDoMes(r.competencia)} · ${r.cliente.nome}`}
      author={r.agencia ?? "Vetor Flow"}
      subject="Relatório mensal"
    >
      <CapaPdf
        r={r}
        horizontal={horizontal}
        A={A}
        P={P}
        imagens={imagensCapa}
      />

      <Page
        size="A4"
        orientation={horizontal ? "landscape" : "portrait"}
        style={s.pagina}
      >
        <View style={s.cabecalho} fixed>
          <Text>
            {(r.agencia ?? "Vetor Flow").toUpperCase()} · RELATÓRIO MENSAL
          </Text>
          <Text>
            {r.cliente.nome} · {rotuloDoMes(r.competencia)}
          </Text>
        </View>

        <View style={s.corpo}>
          <Secao n="01" titulo="Visão geral" P={P} />
          <View style={[s.linha, { gap }]} wrap={false}>
            <View
              style={[
                s.hero,
                { backgroundColor: P.acento, flex: horizontal ? 2 : 3 },
              ]}
            >
              <Text style={s.heroRotulo}>PEÇAS TRABALHADAS</Text>
              <Text style={s.heroNumero}>{numero(t.total)}</Text>
              <Text style={s.heroDetalhe}>
                {v.anterior > 0 || v.atual > 0
                  ? v.diferenca === 0
                    ? "igual ao mês anterior"
                    : `${v.diferenca > 0 ? "+" : "−"}${numero(Math.abs(v.diferenca))} que no mês anterior`
                  : rotuloDoMes(r.competencia)}
              </Text>
            </View>
            <View
              style={[
                s.resumo,
                { backgroundColor: P.suave, flex: horizontal ? 4 : 5 },
              ]}
            >
              <Text style={{ fontSize: 10.5, fontWeight: 600, color: P.forte }}>
                O mês em resumo
              </Text>
              {destaques(r)
                .slice(0, horizontal ? 4 : 5)
                .map((f) => (
                  <View key={f} style={s.bullet}>
                    <View style={[s.ponto, { backgroundColor: P.acento }]} />
                    <Text style={{ flex: 1, lineHeight: 1.3 }}>{f}</Text>
                  </View>
                ))}
            </View>
          </View>

          <View style={s.linha} wrap={false}>
            <Tile
              rotulo="Aprovadas"
              valor={numero(t.aprovadas)}
              detalhe={pctAprov !== null ? `${pctAprov}% das peças` : undefined}
              cor={P.acento}
            />
            <Tile
              rotulo="Aprovadas de primeira"
              valor={pctPrimeira !== null ? `${pctPrimeira}%` : "—"}
              detalhe="sem pedido de ajuste"
              cor={P.acento}
            />
            <Tile
              rotulo="Tempo de resposta"
              valor={
                r.tempo_resposta_dias !== null
                  ? `${decimal(r.tempo_resposta_dias)} d`
                  : "—"
              }
              detalhe="média das aprovações"
              cor={P.acento}
            />
          </View>

          <View wrap={false} style={{ gap: 14 }}>
            <Secao n="02" titulo="Evolução e andamento" P={P} />
            <View style={[s.linha, { gap }]}>
              <Cartao
                titulo="Peças por mês"
                sub="Últimos seis meses, sem as canceladas"
                estilo={{ flex: horizontal ? 3 : 1 }}
              >
                <Colunas
                  P={P}
                  dados={r.evolucao}
                  atual={r.competencia}
                  largura={larguraGrafico}
                />
              </Cartao>
              {horizontal ? (
                <Cartao
                  titulo="Onde estão as peças"
                  sub={`${numero(t.total)} em ${rotuloDoMes(r.competencia)}`}
                  estilo={{ flex: 2 }}
                >
                  {segmentos.length ? (
                    <Segmentada partes={segmentos} />
                  ) : (
                    <Text style={{ color: COR.suave }}>
                      Nenhuma peça neste mês.
                    </Text>
                  )}
                  <Text style={{ fontSize: 8, color: COR.suave, marginTop: 4 }}>
                    Rodadas de ajuste: {numero(t.rodadas)} · acima do combinado
                    ({numero(r.cliente.rodadas_incluidas)} por peça):{" "}
                    {numero(t.pecas_acima_das_rodadas)}
                  </Text>
                </Cartao>
              ) : null}
            </View>
          </View>

          {!horizontal ? (
            <Cartao
              titulo="Onde estão as peças"
              sub={`${numero(t.total)} em ${rotuloDoMes(r.competencia)}`}
            >
              {segmentos.length ? (
                <Segmentada partes={segmentos} />
              ) : (
                <Text style={{ color: COR.suave }}>
                  Nenhuma peça neste mês.
                </Text>
              )}
              <Text style={{ fontSize: 8, color: COR.suave, marginTop: 4 }}>
                Rodadas de ajuste: {numero(t.rodadas)} · acima do combinado (
                {numero(r.cliente.rodadas_incluidas)} por peça):{" "}
                {numero(t.pecas_acima_das_rodadas)}
              </Text>
            </Cartao>
          ) : null}

          {r.por_formato.length > 0 || marcas.length > 0 ? (
            <View wrap={false} style={{ gap: 14 }}>
              <Secao n="03" titulo="Produção" P={P} />
              <View style={[s.linha, { gap }]}>
                {r.por_formato.length > 0 ? (
                  <Cartao
                    titulo="O que foi produzido"
                    sub="Peças por formato"
                    estilo={{ flex: 1 }}
                  >
                    <Barras
                      P={P}
                      itens={r.por_formato.map((f) => ({
                        rotulo: f.formato,
                        valor: f.total,
                      }))}
                    />
                  </Cartao>
                ) : null}
                {marcas.length > 0 ? (
                  <Cartao
                    titulo="Por marca"
                    sub="Peças de cada marca"
                    estilo={{ flex: 1 }}
                  >
                    <Segmentada partes={marcas} />
                  </Cartao>
                ) : null}
              </View>
            </View>
          ) : null}

          {r.franquia && r.franquia.length > 0 ? (
            <View wrap={false} style={{ gap: 14 }}>
              <Secao
                n={r.por_formato.length > 0 || marcas.length > 0 ? "04" : "03"}
                titulo="Contrato e projeto"
                P={P}
              />
              <Cartao
                titulo="Contratado e usado"
                sub="O que o contrato inclui em relação ao que já foi usado"
              >
                <View
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    columnGap: 18,
                    rowGap: 10,
                  }}
                >
                  {r.franquia.map((f) => (
                    <View
                      key={`${f.formato}-${f.marca ?? ""}`}
                      style={{ width: horizontal ? "31%" : "47%" }}
                    >
                      <Medidor
                        P={P}
                        rotulo={
                          f.marca ? `${f.formato} · ${f.marca}` : f.formato
                        }
                        usado={f.usado}
                        total={f.contratado}
                        excedente={f.excedente}
                      />
                    </View>
                  ))}
                </View>
              </Cartao>
            </View>
          ) : null}

          {r.entregaveis && r.entregaveis.length > 0 ? (
            <View wrap={false} style={{ gap: 14 }}>
              {!(r.franquia && r.franquia.length > 0) ? (
                <Secao
                  n={
                    r.por_formato.length > 0 || marcas.length > 0 ? "04" : "03"
                  }
                  titulo="Contrato e projeto"
                  P={P}
                />
              ) : null}
              <Cartao
                titulo="Projeto: entregáveis"
                sub={
                  r.atrasos && r.atrasos.dias > 0
                    ? `Cronograma deslocado em ${numero(r.atrasos.dias)} dias por atrasos no envio de materiais`
                    : "Andamento dos entregáveis combinados"
                }
              >
                {r.entregaveis.map((e) => (
                  <View
                    key={`${e.contrato}-${e.titulo}`}
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      borderTopWidth: 1,
                      borderTopColor: COR.linha,
                      paddingTop: 5,
                    }}
                    wrap={false}
                  >
                    <Text style={{ flex: 1 }}>{e.titulo}</Text>
                    <Text style={{ color: COR.suave, width: 150 }}>
                      {e.estado === "entregue"
                        ? `Entregue${e.entregue_em ? ` em ${dataCurta(e.entregue_em)}` : ""}`
                        : `Prazo ${dataCurta(e.prazo)}`}
                    </Text>
                  </View>
                ))}
              </Cartao>
            </View>
          ) : null}
        </View>

        <View style={s.rodape} fixed>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- Image do react-pdf, não é <img> */}
            <Image src={LOGO_VETOR_FLOW} style={{ height: 11, width: 48 }} />
            <Text>
              Gerado em {geradoEm} · dados de {rotuloDoMes(r.competencia)}
            </Text>
          </View>
          <Text render={({ pageNumber }) => `Página ${pageNumber - 1}`} />
        </View>
      </Page>

      <ContracapaPdf
        r={r}
        horizontal={horizontal}
        A={A}
        P={P}
        imagens={imagensCapa}
      />
    </Document>
  );
}

export async function gerarPdf(
  r: Relatorio,
  formato: FormatoPdf,
  identidade?: IdentidadePdf,
): Promise<Buffer> {
  registrarFontes();
  return renderToBuffer(
    <RelatorioPdf r={r} formato={formato} identidade={identidade} />,
  );
}
