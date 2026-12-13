import { NextResponse, type NextRequest } from "next/server";
import { celulaCsv, mesValido, ROTULO_CATEGORIA_DESPESA } from "@/lib/diarias";
import { temPermissao } from "@/lib/permissoes";
import { obterSessao } from "@/lib/sessao";
import { carregarDespesas } from "../dados";

/** Planilha (CSV) das despesas das diárias do mês, com as mesmas regras de acesso da tela. */
export async function GET(req: NextRequest) {
  const { ativo } = await obterSessao();
  if (
    !ativo ||
    ativo.cargo.tipo !== "equipe" ||
    !temPermissao(ativo.cargo.permissoes, "contratos.ver")
  )
    return new NextResponse("Sem permissão.", { status: 403 });

  const hoje = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const mes = mesValido(req.nextUrl.searchParams.get("mes") ?? undefined, hoje);
  const c = req.nextUrl.searchParams.get("cliente");
  const cliente = c && /^[0-9a-f-]{36}$/i.test(c) ? c : null;

  const { linhas } = await carregarDespesas(mes, cliente);
  const cabecalho = [
    "Data",
    "Cliente",
    "Local",
    "Situação",
    "Categoria",
    "Descrição",
    "Valor (R$)",
  ];
  const corpo = linhas.map((l) =>
    [
      l.data.split("-").reverse().join("/"),
      l.cliente,
      l.local,
      l.status === "realizada" ? "Realizada" : "Confirmada",
      ROTULO_CATEGORIA_DESPESA[l.categoria],
      l.descricao,
      l.valor.toFixed(2).replace(".", ","),
    ]
      .map(celulaCsv)
      .join(";"),
  );
  const csv = "﻿" + [cabecalho.map(celulaCsv).join(";"), ...corpo].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="despesas-diarias-${mes}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
