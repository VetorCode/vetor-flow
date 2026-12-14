"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Pacote } from "@/lib/pacotes";
import { ROTULO_COBRANCA_ITEM, type CobrancaItem } from "@/lib/propostas";
import { salvarPacote } from "../actions";

type ServicoOpcao = {
  id: string;
  nome: string;
  descricao: string | null;
  inclui: string[];
  valor_padrao: number | string | null;
  periodicidade_padrao: CobrancaItem;
};

type ItemEd = {
  chave: string;
  servico_id: string;
  titulo: string;
  descricao: string;
  inclui: string;
  quantidade: string;
  periodicidade: CobrancaItem;
  valor: string;
};

const campo = "flex flex-col gap-1 text-sm font-medium";
const area =
  "min-h-16 w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-normal shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";
const seletor =
  "h-10 rounded-md border border-input bg-card px-3 text-sm font-normal";

const itemVazio = (): ItemEd => ({
  chave: crypto.randomUUID(),
  servico_id: "",
  titulo: "",
  descricao: "",
  inclui: "",
  quantidade: "1",
  periodicidade: "mensal",
  valor: "",
});

export function EditorPacote({
  pacote,
  servicos,
}: {
  pacote: Pacote | null;
  servicos: ServicoOpcao[];
}) {
  const router = useRouter();
  const [nome, setNome] = useState(pacote?.nome ?? "");
  const [descricao, setDescricao] = useState(pacote?.descricao ?? "");
  const [itens, setItens] = useState<ItemEd[]>(
    pacote?.itens.length
      ? pacote.itens.map((i) => ({
          chave: crypto.randomUUID(),
          servico_id: i.servico_id ?? "",
          titulo: i.titulo,
          descricao: i.descricao ?? "",
          inclui: i.inclui.join("\n"),
          quantidade: String(i.quantidade),
          periodicidade: i.periodicidade,
          valor: String(i.valor_unitario).replace(".", ","),
        }))
      : [itemVazio()],
  );
  const [msg, setMsg] = useState<{ erro?: string; ok?: string }>({});
  const [pendente, iniciar] = useTransition();
  const setItem = (chave: string, p: Partial<ItemEd>) =>
    setItens((x) => x.map((i) => (i.chave === chave ? { ...i, ...p } : i)));

  function escolherServico(chave: string, id: string) {
    const s = servicos.find((x) => x.id === id);
    if (!s) return setItem(chave, { servico_id: "" });
    setItem(chave, {
      servico_id: id,
      titulo: s.nome,
      descricao: s.descricao ?? "",
      inclui: (s.inclui ?? []).join("\n"),
      periodicidade: s.periodicidade_padrao,
      valor:
        s.valor_padrao == null ? "" : String(s.valor_padrao).replace(".", ","),
    });
  }

  function salvar() {
    setMsg({});
    iniciar(async () => {
      const r = await salvarPacote({
        id: pacote?.id ?? null,
        nome,
        descricao,
        itens: itens.map((i) => ({
          servico_id: i.servico_id || null,
          titulo: i.titulo,
          descricao: i.descricao,
          inclui: i.inclui
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          quantidade: Number(i.quantidade) || 1,
          periodicidade: i.periodicidade,
          valor: i.valor,
        })),
      });
      if (r.erro) return setMsg({ erro: r.erro });
      setMsg({ ok: r.ok });
      if (!pacote) {
        setNome("");
        setDescricao("");
        setItens([itemVazio()]);
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4" data-aviso-sair>
      <div className="grid gap-3 md:grid-cols-2">
        <label className={campo}>
          Nome do pacote
          <Input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            maxLength={80}
            placeholder="Ex.: Social media essencial"
          />
        </label>
        <label className={campo}>
          Descrição (opcional)
          <Input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            maxLength={1000}
          />
        </label>
      </div>

      {itens.map((i, n) => (
        <div
          key={i.chave}
          className="flex flex-col gap-3 rounded-lg border p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">Serviço {n + 1}</h3>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-8"
              aria-label="Remover serviço do pacote"
              disabled={itens.length === 1}
              onClick={() =>
                setItens((x) => x.filter((y) => y.chave !== i.chave))
              }
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <label className={campo}>
            Serviço do catálogo
            <select
              className={seletor}
              value={i.servico_id}
              onChange={(e) => escolherServico(i.chave, e.target.value)}
            >
              <option value="">Sem ligação (só texto)</option>
              {servicos.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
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
              Cobrança
              <select
                className={seletor}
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
              maxLength={2000}
              onChange={(e) => setItem(i.chave, { descricao: e.target.value })}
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
        </div>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setItens((x) => [...x, itemVazio()])}
        >
          <Plus className="size-4" /> Adicionar serviço ao pacote
        </Button>
        <Button type="button" disabled={pendente} onClick={salvar}>
          {pendente ? "Salvando…" : pacote ? "Salvar pacote" : "Criar pacote"}
        </Button>
        {msg.erro && (
          <p role="alert" className="text-sm text-destructive">
            {msg.erro}
          </p>
        )}
        {msg.ok && (
          <p role="status" className="text-sm text-emerald-700">
            {msg.ok}
          </p>
        )}
      </div>
    </div>
  );
}
