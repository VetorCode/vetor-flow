"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dinheiro } from "@/lib/contratos";
import {
  ROTULO_COBRANCA_ITEM,
  totaisDaProposta,
  type CobrancaItem,
} from "@/lib/propostas";
import { salvarProposta } from "./actions";

type Opcao = { id: string; nome: string };

export type ItemForm = {
  chave: string;
  titulo: string;
  descricao: string;
  inclui: string; // uma linha por item
  etapa: string;
  prazo: string;
  incluido: boolean;
  vinculo: string;
  quantidade: string;
  periodicidade: CobrancaItem;
  valor: string;
};

export type DadosForm = {
  id: string | null;
  cliente_id: string | null;
  prospecto: string;
  contato_nome: string;
  contato_email: string;
  contato_telefone: string;
  titulo: string;
  introducao: string;
  condicoes: string;
  validade: string;
  avista: { ativo: boolean; detalhe: string };
  parcelado: { ativo: boolean; parcelas: string; detalhe: string };
  recorrente: { ativo: boolean; detalhe: string };
  itens: ItemForm[];
};

let contador = 0;
export const novaChave = () => `i${++contador}`;
export const itemVazio = (): ItemForm => ({
  chave: novaChave(),
  titulo: "",
  descricao: "",
  inclui: "",
  etapa: "",
  prazo: "",
  incluido: true,
  vinculo: "",
  quantidade: "1",
  periodicidade: "mensal",
  valor: "",
});

const campo = "flex flex-col gap-1 text-sm font-medium";
const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

function numero(v: string) {
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function FormularioProposta({
  inicial,
  clientes,
  formatos,
  servicos,
}: {
  inicial: DadosForm;
  clientes: Opcao[];
  formatos: Opcao[];
  servicos: Opcao[];
}) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [erro, setErro] = useState("");
  const [pendente, iniciar] = useTransition();
  const set = <K extends keyof DadosForm>(k: K, v: DadosForm[K]) =>
    setD((x) => ({ ...x, [k]: v }));
  const setItem = (chave: string, p: Partial<ItemForm>) =>
    setD((x) => ({
      ...x,
      itens: x.itens.map((i) => (i.chave === chave ? { ...i, ...p } : i)),
    }));
  const mover = (n: number, delta: number) =>
    setD((x) => {
      const itens = [...x.itens];
      const m = n + delta;
      if (m < 0 || m >= itens.length) return x;
      [itens[n], itens[m]] = [itens[m]!, itens[n]!];
      return { ...x, itens };
    });

  const totais = totaisDaProposta(
    d.itens.map((i) => ({
      quantidade: Number(i.quantidade) || 1,
      valor_unitario: numero(i.valor),
      periodicidade: i.periodicidade,
      incluido: i.incluido,
    })),
  );

  function salvar() {
    setErro("");
    iniciar(async () => {
      const r = await salvarProposta({
        id: d.id,
        cliente_id: d.cliente_id,
        prospecto: d.prospecto,
        contato_nome: d.contato_nome,
        contato_email: d.contato_email,
        contato_telefone: d.contato_telefone,
        titulo: d.titulo,
        introducao: d.introducao,
        condicoes: d.condicoes,
        validade: d.validade || null,
        pagamento: {
          avista: d.avista,
          parcelado: {
            ...d.parcelado,
            parcelas: Number(d.parcelado.parcelas) || 1,
          },
          recorrente: d.recorrente,
        },
        itens: d.itens.map((i) => ({
          titulo: i.titulo,
          descricao: i.descricao,
          inclui: i.inclui
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          etapa: i.etapa,
          prazo: i.prazo,
          incluido: i.incluido,
          vinculo: i.vinculo,
          quantidade: Number(i.quantidade) || 1,
          periodicidade: i.periodicidade,
          valor: i.valor,
        })),
      });
      if (r.erro || !r.id) {
        setErro(r.erro ?? "Não foi possível salvar.");
        return;
      }
      router.push(`/propostas/${r.id}`);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-4">
        <h2 className="text-base font-bold">Para quem é</h2>
        <label className={campo}>
          Cliente que já existe (ou deixe vazio para uma empresa nova)
          <select
            className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal"
            value={d.cliente_id ?? ""}
            onChange={(e) => set("cliente_id", e.target.value || null)}
          >
            <option value="">Empresa nova (prospecto)</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        {!d.cliente_id && (
          <div className="grid gap-3 md:grid-cols-2">
            <label className={campo}>
              Nome da empresa
              <Input
                value={d.prospecto}
                onChange={(e) => set("prospecto", e.target.value)}
                maxLength={120}
              />
            </label>
            <label className={campo}>
              Contato
              <Input
                value={d.contato_nome}
                onChange={(e) => set("contato_nome", e.target.value)}
                maxLength={120}
              />
            </label>
            <label className={campo}>
              E-mail
              <Input
                type="email"
                value={d.contato_email}
                onChange={(e) => set("contato_email", e.target.value)}
                maxLength={160}
              />
            </label>
            <label className={campo}>
              Telefone
              <Input
                value={d.contato_telefone}
                onChange={(e) => set("contato_telefone", e.target.value)}
                maxLength={30}
              />
            </label>
          </div>
        )}
      </Card>

      <Card className="gap-4">
        <h2 className="text-base font-bold">Proposta</h2>
        <label className={campo}>
          Título
          <Input
            value={d.titulo}
            onChange={(e) => set("titulo", e.target.value)}
            maxLength={160}
            placeholder="Ex.: Marketing e filmagem 2027"
          />
        </label>
        <label className={campo}>
          Válida até
          <Input
            type="date"
            value={d.validade}
            onChange={(e) => set("validade", e.target.value)}
            className="w-44"
          />
        </label>
        <label className={campo}>
          Introdução
          <textarea
            className={area}
            value={d.introducao}
            onChange={(e) => set("introducao", e.target.value)}
            maxLength={4000}
          />
        </label>
      </Card>

      <div className="flex flex-col gap-3">
        <h2 className="text-base font-bold">Serviços</h2>
        {d.itens.map((i, n) => (
          <Card key={i.chave} className="gap-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={i.incluido}
                  onChange={(e) =>
                    setItem(i.chave, { incluido: e.target.checked })
                  }
                />
                Incluído no total
              </label>
              <div className="flex gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Subir"
                  onClick={() => mover(n, -1)}
                >
                  <ArrowUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Descer"
                  onClick={() => mover(n, 1)}
                >
                  <ArrowDown className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Remover serviço"
                  onClick={() =>
                    setD((x) => ({
                      ...x,
                      itens: x.itens.filter((y) => y.chave !== i.chave),
                    }))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className={campo}>
                Nome do serviço
                <Input
                  value={i.titulo}
                  onChange={(e) => setItem(i.chave, { titulo: e.target.value })}
                  maxLength={160}
                />
              </label>
              <label className={campo}>
                Etapa (opcional)
                <Input
                  value={i.etapa}
                  onChange={(e) => setItem(i.chave, { etapa: e.target.value })}
                  maxLength={60}
                  placeholder="Ex.: Etapa 1, Lançamento"
                />
              </label>
              <label className={campo}>
                Cobrança
                <select
                  className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal"
                  value={i.periodicidade}
                  onChange={(e) =>
                    setItem(i.chave, {
                      periodicidade: e.target.value as CobrancaItem,
                    })
                  }
                >
                  {(Object.keys(ROTULO_COBRANCA_ITEM) as CobrancaItem[]).map(
                    (p) => (
                      <option key={p} value={p}>
                        {ROTULO_COBRANCA_ITEM[p]}
                      </option>
                    ),
                  )}
                </select>
              </label>
              <label className={campo}>
                Prazo (opcional)
                <Input
                  value={i.prazo}
                  onChange={(e) => setItem(i.chave, { prazo: e.target.value })}
                  maxLength={60}
                  placeholder="Ex.: 30 dias, ou 12 meses"
                />
              </label>
              <label className={campo}>
                Valor unitário (R$)
                <Input
                  inputMode="decimal"
                  value={i.valor}
                  onChange={(e) => setItem(i.chave, { valor: e.target.value })}
                  placeholder="1.500,00"
                />
              </label>
              <label className={campo}>
                Quantidade
                <Input
                  inputMode="numeric"
                  value={i.quantidade}
                  onChange={(e) =>
                    setItem(i.chave, { quantidade: e.target.value })
                  }
                  className="w-28"
                />
              </label>
            </div>
            <label className={campo}>
              Descrição
              <textarea
                className={area}
                value={i.descricao}
                onChange={(e) =>
                  setItem(i.chave, { descricao: e.target.value })
                }
                maxLength={2000}
              />
            </label>
            <label className={campo}>
              O que inclui (uma linha por item)
              <textarea
                className={area}
                value={i.inclui}
                onChange={(e) => setItem(i.chave, { inclui: e.target.value })}
              />
            </label>
            <label className={campo}>
              Ligar ao catálogo (vira franquia do contrato quando aprovada)
              <select
                className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal"
                value={i.vinculo}
                onChange={(e) => setItem(i.chave, { vinculo: e.target.value })}
              >
                <option value="">Sem ligação (só texto)</option>
                <optgroup label="Formatos">
                  {formatos.map((f) => (
                    <option key={f.id} value={`formato:${f.id}`}>
                      {f.nome}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Serviços">
                  {servicos.map((s) => (
                    <option key={s.id} value={`servico:${s.id}`}>
                      {s.nome}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </Card>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() =>
            setD((x) => ({ ...x, itens: [...x.itens, itemVazio()] }))
          }
        >
          <Plus className="size-4" /> Adicionar serviço
        </Button>
        <p className="text-sm tabular-nums">
          Total: <strong>{dinheiro(totais.mensal)}</strong> por mês ·{" "}
          <strong>{dinheiro(totais.unico)}</strong> pagamento único
        </p>
      </div>

      <Card className="gap-3">
        <h2 className="text-base font-bold">Pagamento e condições</h2>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.avista.ativo}
            onChange={(e) =>
              set("avista", { ...d.avista, ativo: e.target.checked })
            }
          />
          À vista
        </label>
        {d.avista.ativo && (
          <Input
            value={d.avista.detalhe}
            onChange={(e) =>
              set("avista", { ...d.avista, detalhe: e.target.value })
            }
            placeholder="Ex.: 10% de desconto"
            maxLength={300}
          />
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.parcelado.ativo}
            onChange={(e) =>
              set("parcelado", { ...d.parcelado, ativo: e.target.checked })
            }
          />
          Parcelado
        </label>
        {d.parcelado.ativo && (
          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              value={d.parcelado.parcelas}
              onChange={(e) =>
                set("parcelado", { ...d.parcelado, parcelas: e.target.value })
              }
              className="w-24"
              aria-label="Parcelas"
            />
            <Input
              value={d.parcelado.detalhe}
              onChange={(e) =>
                set("parcelado", { ...d.parcelado, detalhe: e.target.value })
              }
              placeholder="Ex.: sem juros no cartão"
              maxLength={300}
            />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={d.recorrente.ativo}
            onChange={(e) =>
              set("recorrente", { ...d.recorrente, ativo: e.target.checked })
            }
          />
          Recorrente (mensal)
        </label>
        {d.recorrente.ativo && (
          <Input
            value={d.recorrente.detalhe}
            onChange={(e) =>
              set("recorrente", { ...d.recorrente, detalhe: e.target.value })
            }
            placeholder="Ex.: mínimo de 3 meses, vence todo dia 10"
            maxLength={300}
          />
        )}
        <label className={campo}>
          Observações e condições
          <textarea
            className={area}
            value={d.condicoes}
            onChange={(e) => set("condicoes", e.target.value)}
            maxLength={4000}
          />
        </label>
      </Card>

      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" onClick={salvar} disabled={pendente}>
          {pendente ? "Salvando…" : "Salvar proposta"}
        </Button>
        <Button type="button" variant="ghost" onClick={() => router.back()}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
