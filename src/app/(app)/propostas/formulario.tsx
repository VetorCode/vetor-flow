"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { voltarSemAviso } from "@/components/aviso-sair-sem-salvar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { dinheiro } from "@/lib/contratos";
import {
  ROTULO_AGRUPAR_POR,
  ROTULO_COBRANCA_ITEM,
  totaisDaProposta,
  valorFinalDaProposta,
  type AgruparPor,
  type CobrancaItem,
} from "@/lib/propostas";
import { EditorBlocos, EditorSecoes } from "./editor-blocos";
import { cadastrarServicoNaProposta, salvarProposta } from "./actions";
import type { Pacote } from "@/lib/pacotes";
import type { OpcaoLead, ServicoCatalogo } from "./dados";
import { itemVazio, type DadosForm, type ItemForm } from "./itens-form";

type Opcao = { id: string; nome: string };

const servicoNovoVazio = {
  nome: "",
  descricao: "",
  inclui: "",
  valor: "",
  periodicidade: "mensal" as CobrancaItem,
};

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
  servicos: servicosIniciais,
  sugestoes: sugestoesIniciais,
  pacotes,
  previas = {},
  leads = [],
}: {
  inicial: DadosForm;
  clientes: Opcao[];
  formatos: Opcao[];
  servicos: ServicoCatalogo[];
  sugestoes: ServicoCatalogo[];
  pacotes: Pacote[];
  previas?: Record<string, string>;
  leads?: OpcaoLead[];
}) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [erro, setErro] = useState("");
  const [servicos, setServicos] = useState(servicosIniciais);
  const [sugestoes, setSugestoes] = useState(sugestoesIniciais);
  const [criando, setCriando] = useState<string | null>(null);
  const [novo, setNovo] = useState(servicoNovoVazio);
  const [erroNovo, setErroNovo] = useState("");
  const [salvandoNovo, iniciarNovo] = useTransition();
  const [pendente, iniciar] = useTransition();
  const set = <K extends keyof DadosForm>(k: K, v: DadosForm[K]) =>
    setD((x) => ({ ...x, [k]: v }));
  const setItem = (chave: string, p: Partial<ItemForm>) =>
    setD((x) => ({
      ...x,
      itens: x.itens.map((i) => (i.chave === chave ? { ...i, ...p } : i)),
    }));
  /** Escolher um serviço do catálogo preenche nome, descrição, o que inclui, cobrança e valor. */
  const escolherVinculo = (chave: string, vinculo: string) => {
    const [tipo, vid] = vinculo.split(":");
    const base =
      tipo === "servico"
        ? servicos.find((s) => s.id === vid)
        : tipo === "sugestao"
          ? sugestoes.find((s) => s.id === vid)
          : undefined;
    if (!base) {
      setItem(chave, { vinculo });
      return;
    }
    setItem(chave, {
      vinculo,
      titulo: base.nome,
      descricao: base.descricao ?? "",
      inclui: (base.inclui ?? []).join("\n"),
      periodicidade: base.periodicidade_padrao,
      valor:
        base.valor_padrao == null
          ? ""
          : String(base.valor_padrao).replace(".", ","),
    });
  };
  function cadastrarNovo(chave: string) {
    setErroNovo("");
    iniciarNovo(async () => {
      const r = await cadastrarServicoNaProposta({
        nome: novo.nome,
        descricao: novo.descricao,
        inclui: novo.inclui
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        valor: novo.valor,
        periodicidade: novo.periodicidade,
      });
      if (r.erro || !r.id || !r.tipo) {
        setErroNovo(r.erro ?? "Não foi possível cadastrar.");
        return;
      }
      const item: ServicoCatalogo = {
        id: r.id,
        nome: novo.nome.trim(),
        descricao: novo.descricao.trim() || null,
        inclui: novo.inclui
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean),
        valor_padrao: novo.valor ? numero(novo.valor) : null,
        periodicidade_padrao: novo.periodicidade,
      };
      if (r.tipo === "servico") setServicos((x) => [...x, item]);
      else setSugestoes((x) => [...x, item]);
      setItem(chave, {
        vinculo: `${r.tipo === "servico" ? "servico" : "sugestao"}:${r.id}`,
        titulo: item.nome,
        descricao: item.descricao ?? "",
        inclui: item.inclui.join("\n"),
        periodicidade: item.periodicidade_padrao,
        valor: novo.valor,
      });
      setNovo(servicoNovoVazio);
      setCriando(null);
    });
  }
  /** Põe todos os serviços do pacote na proposta; o item vazio de partida é aproveitado. */
  const adicionarPacote = (id: string) => {
    const pac = pacotes.find((x) => x.id === id);
    if (!pac) return;
    const novos = pac.itens.map((p) => ({
      ...itemVazio(),
      titulo: p.titulo,
      descricao: p.descricao ?? "",
      inclui: p.inclui.join("\n"),
      vinculo: p.servico_id ? `servico:${p.servico_id}` : "",
      quantidade: String(p.quantidade),
      periodicidade: p.periodicidade,
      valor: String(p.valor_unitario).replace(".", ","),
    }));
    setD((x) => {
      const vazio = (i: ItemForm) => !i.titulo.trim() && !i.vinculo;
      const atuais = x.itens.length === 1 && vazio(x.itens[0]!) ? [] : x.itens;
      return { ...x, itens: [...atuais, ...novos] };
    });
  };
  const mover = (n: number, delta: number) =>
    setD((x) => {
      const itens = [...x.itens];
      const m = n + delta;
      if (m < 0 || m >= itens.length) return x;
      [itens[n], itens[m]] = [itens[m]!, itens[n]!];
      return { ...x, itens };
    });

  const itensDeValor = d.itens.map((i) => ({
    quantidade: Number(i.quantidade) || 1,
    valor_unitario: numero(i.valor),
    periodicidade: i.periodicidade,
    incluido: i.incluido,
    prazo: i.prazo,
  }));
  const totais = totaisDaProposta(itensDeValor);
  const final = valorFinalDaProposta(itensDeValor);

  function escolherLead(id: string | null) {
    const l = leads.find((x) => x.id === id);
    setD((x) => ({
      ...x,
      lead_id: id,
      // ao ligar o lead, completa só o que ainda está vazio
      prospecto: !x.cliente_id && !x.prospecto && l ? l.empresa : x.prospecto,
      contato_nome: !x.contato_nome && l ? l.contato : x.contato_nome,
    }));
  }

  function salvar() {
    setErro("");
    iniciar(async () => {
      const r = await salvarProposta({
        id: d.id,
        lead_id: d.lead_id,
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
        agrupar_por: d.agrupar_por,
        blocos: d.blocos,
        itens: d.itens.map((i) => ({
          titulo: i.titulo,
          descricao: i.descricao,
          inclui: i.inclui
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean),
          etapa: i.etapa,
          grupo: i.grupo,
          secoes: i.secoes,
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
    <div className="flex flex-col gap-6" data-aviso-sair>
      <Card className="gap-4">
        <h2 className="text-base font-bold">Para quem é</h2>
        <label className={campo}>
          Lead do CRM (opcional)
          <select
            className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal"
            value={d.lead_id ?? ""}
            onChange={(e) => escolherLead(e.target.value || null)}
          >
            <option value="">Sem lead</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>
                {l.rotulo}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-muted-foreground">
            Ao ligar, o lead passa para a etapa Proposta; aprovada a proposta,
            ele vira Ganho.
          </span>
        </label>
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

      <EditorBlocos
        blocos={d.blocos}
        onChange={(blocos) => set("blocos", blocos)}
        previas={previas}
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-base font-bold">Serviços</h2>
          <label className="flex items-center gap-2 text-sm font-medium">
            No link, agrupar os serviços
            <select
              className="h-9 rounded-md border border-input bg-card px-3 text-sm font-normal"
              value={d.agrupar_por}
              onChange={(e) => set("agrupar_por", e.target.value as AgruparPor)}
            >
              {(Object.keys(ROTULO_AGRUPAR_POR) as AgruparPor[]).map((k) => (
                <option key={k} value={k}>
                  {ROTULO_AGRUPAR_POR[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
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
            <div className="flex flex-col gap-2 rounded-lg border border-dashed bg-muted/30 p-3">
              <label className={campo}>
                Serviço do catálogo
                <select
                  className="h-10 rounded-md border border-input bg-card px-3 text-sm font-normal"
                  value={i.vinculo}
                  onChange={(e) => escolherVinculo(i.chave, e.target.value)}
                >
                  <option value="">Sem ligação (só texto)</option>
                  <optgroup label="Serviços">
                    {servicos.map((s) => (
                      <option key={s.id} value={`servico:${s.id}`}>
                        {s.nome}
                      </option>
                    ))}
                  </optgroup>
                  {sugestoes.length > 0 && (
                    <optgroup label="Novos, esperando confirmação">
                      {sugestoes.map((s) => (
                        <option key={s.id} value={`sugestao:${s.id}`}>
                          {s.nome} (pendente)
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Formatos">
                    {formatos.map((f) => (
                      <option key={f.id} value={`formato:${f.id}`}>
                        {f.nome}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <p className="text-xs text-muted-foreground">
                Ao escolher, o nome, a descrição, o que inclui e o valor entram
                sozinhos (você pode ajustar para esta proposta). O serviço
                ligado vira o que é contratado e executado quando a proposta é
                aprovada.
              </p>
              {i.vinculo.startsWith("sugestao:") && (
                <p className="text-xs font-medium text-amber-700">
                  Serviço novo: o gestor ou o dono precisa confirmar antes de a
                  proposta ser aprovada.
                </p>
              )}
              {criando === i.chave ? (
                <div className="flex flex-col gap-2 rounded-md border bg-card p-3">
                  <h3 className="text-sm font-bold">Cadastrar serviço novo</h3>
                  <Input
                    value={novo.nome}
                    onChange={(e) => setNovo({ ...novo, nome: e.target.value })}
                    placeholder="Nome do serviço"
                    maxLength={80}
                    aria-label="Nome do novo serviço"
                  />
                  <textarea
                    className={area}
                    value={novo.descricao}
                    onChange={(e) =>
                      setNovo({ ...novo, descricao: e.target.value })
                    }
                    placeholder="Descrição"
                    maxLength={2000}
                    aria-label="Descrição do novo serviço"
                  />
                  <textarea
                    className={area}
                    value={novo.inclui}
                    onChange={(e) =>
                      setNovo({ ...novo, inclui: e.target.value })
                    }
                    placeholder="O que inclui (uma linha por item)"
                    aria-label="O que o novo serviço inclui"
                  />
                  <div className="flex flex-wrap gap-2">
                    <select
                      className="h-10 rounded-md border border-input bg-card px-3 text-sm"
                      value={novo.periodicidade}
                      onChange={(e) =>
                        setNovo({
                          ...novo,
                          periodicidade: e.target.value as CobrancaItem,
                        })
                      }
                      aria-label="Cobrança padrão"
                    >
                      {(
                        Object.keys(ROTULO_COBRANCA_ITEM) as CobrancaItem[]
                      ).map((p) => (
                        <option key={p} value={p}>
                          {ROTULO_COBRANCA_ITEM[p]}
                        </option>
                      ))}
                    </select>
                    <Input
                      inputMode="decimal"
                      value={novo.valor}
                      onChange={(e) =>
                        setNovo({ ...novo, valor: e.target.value })
                      }
                      placeholder="Valor padrão (R$)"
                      className="w-44"
                      aria-label="Valor padrão"
                    />
                  </div>
                  {erroNovo && (
                    <p role="alert" className="text-sm text-destructive">
                      {erroNovo}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      size="sm"
                      disabled={salvandoNovo}
                      onClick={() => cadastrarNovo(i.chave)}
                    >
                      {salvandoNovo ? "Cadastrando…" : "Cadastrar serviço"}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setCriando(null);
                        setErroNovo("");
                      }}
                    >
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="self-start"
                  onClick={() => {
                    setNovo(servicoNovoVazio);
                    setErroNovo("");
                    setCriando(i.chave);
                  }}
                >
                  <Plus className="size-4" /> Cadastrar serviço novo
                </Button>
              )}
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
                Tipo de serviço (opcional)
                <Input
                  value={i.grupo}
                  onChange={(e) => setItem(i.chave, { grupo: e.target.value })}
                  maxLength={60}
                  placeholder="Ex.: Marketing, Branding, Audiovisual"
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
            <EditorSecoes
              secoes={i.secoes}
              onChange={(secoes) => setItem(i.chave, { secoes })}
            />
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
        {pacotes.length > 0 && (
          <label className={campo}>
            Adicionar um pacote de serviços
            <select
              className="h-10 max-w-sm rounded-md border border-input bg-card px-3 text-sm font-normal"
              value=""
              onChange={(e) => adicionarPacote(e.target.value)}
            >
              <option value="">Escolha um pacote…</option>
              {pacotes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} ({p.itens.length}{" "}
                  {p.itens.length === 1 ? "serviço" : "serviços"})
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="text-sm tabular-nums">
          Total: <strong>{dinheiro(totais.mensal)}</strong> por mês ·{" "}
          <strong>{dinheiro(totais.unico)}</strong> pagamento único
        </p>
        <p className="text-sm tabular-nums">
          Valor final:{" "}
          {final ? (
            <>
              <strong>{dinheiro(final.total)}</strong>
              {final.meses > 0 && ` em ${final.meses} meses`}
              {final.semPrazo > 0 && (
                <span className="text-amber-700">
                  {" "}
                  · {final.semPrazo} serviço{final.semPrazo === 1 ? "" : "s"}{" "}
                  mensal{final.semPrazo === 1 ? "" : "is"} sem prazo ficou fora
                  (informe, ex.: 12 meses)
                </span>
              )}
            </>
          ) : (
            <strong>{dinheiro(0)}</strong>
          )}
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
        <Button type="button" variant="ghost" onClick={voltarSemAviso}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
