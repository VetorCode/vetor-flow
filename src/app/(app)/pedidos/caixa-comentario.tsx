"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type Mencionavel = { id: string; nome: string; cliente?: boolean };

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Pessoas marcadas: as que ainda aparecem como "@Nome" no texto. */
export function mencoesDoTexto(texto: string, pessoas: Mencionavel[]) {
  return pessoas.filter((p) => texto.includes(`@${p.nome}`)).map((p) => p.id);
}

/** Quebra o texto em trechos comuns e menções válidas ("@Nome" de quem está em `nomes`). */
function partirMencoes(texto: string, nomes: string[]) {
  if (!nomes.length) return [{ trecho: texto, mencao: false }];
  const ordenados = [...nomes].sort((a, b) => b.length - a.length);
  const escapa = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return texto
    .split(new RegExp(`(@(?:${ordenados.map(escapa).join("|")}))`, "g"))
    .filter((p) => p !== "")
    .map((p) => ({
      trecho: p,
      mencao: p.startsWith("@") && ordenados.includes(p.slice(1)),
    }));
}

/** Estilo da menção, o mesmo enquanto se digita e no comentário publicado. */
const ESTILO_MENCAO = "rounded bg-primary/15 font-semibold text-primary";

/** Campo de comentário com "@" para marcar alguém da equipe do cliente. */
export function CaixaComentario({
  id,
  pessoas,
  placeholder,
  ajuda,
}: {
  id: string;
  pessoas: Mencionavel[];
  placeholder: string;
  ajuda?: string;
}) {
  const [texto, setTexto] = useState("");
  const [busca, setBusca] = useState<string | null>(null);
  const [indice, setIndice] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const fundo = useRef<HTMLDivElement>(null);

  // o formulário limpa o campo depois de salvar
  useEffect(() => {
    const form = area.current?.form;
    if (!form) return;
    const limpar = () => {
      setTexto("");
      setBusca(null);
    };
    form.addEventListener("reset", limpar);
    return () => form.removeEventListener("reset", limpar);
  }, []);

  const sugestoes = useMemo(() => {
    if (busca === null) return [];
    const q = semAcento(busca);
    return pessoas.filter((p) => semAcento(p.nome).includes(q)).slice(0, 6);
  }, [busca, pessoas]);

  function aoDigitar(valor: string, cursor: number) {
    setTexto(valor);
    const m = /(^|\s)@([^\s@]*)$/.exec(valor.slice(0, cursor));
    setBusca(m ? m[2] : null);
    setIndice(0);
  }

  function escolher(p: Mencionavel) {
    const el = area.current;
    if (!el) return;
    const cursor = el.selectionStart;
    const antes = texto.slice(0, cursor).replace(/@[^\s@]*$/, `@${p.nome} `);
    const novo = antes + texto.slice(cursor);
    setTexto(novo);
    setBusca(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(antes.length, antes.length);
    });
  }

  const marcados = mencoesDoTexto(texto, pessoas);

  return (
    <div className="relative flex flex-col">
      {marcados.map((m) => (
        <input key={m} type="hidden" name="mencoes" value={m} />
      ))}
      <div className="relative rounded-md border border-input bg-card focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30">
        {/* camada de baixo: repete o texto e pinta só as menções */}
        <div
          ref={fundo}
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden px-2.5 py-2 text-sm break-words whitespace-pre-wrap text-transparent"
        >
          {partirMencoes(
            texto,
            pessoas.map((p) => p.nome),
          ).map((t, i) =>
            t.mencao ? (
              <mark key={i} className="rounded bg-primary/20 text-transparent">
                {t.trecho}
              </mark>
            ) : (
              <span key={i}>{t.trecho}</span>
            ),
          )}
          {"\n"}
        </div>
        <textarea
          ref={area}
          onScroll={(e) => {
            if (fundo.current)
              fundo.current.scrollTop = e.currentTarget.scrollTop;
          }}
          id={id}
          name="texto"
          rows={3}
          required
          maxLength={4000}
          value={texto}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={sugestoes.length > 0}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          onChange={(e) => aoDigitar(e.target.value, e.target.selectionStart)}
          onClick={(e) =>
            aoDigitar(e.currentTarget.value, e.currentTarget.selectionStart)
          }
          onKeyDown={(e) => {
            if (!sugestoes.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIndice((i) => (i + 1) % sugestoes.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIndice((i) => (i - 1 + sugestoes.length) % sugestoes.length);
            } else if (e.key === "Enter" || e.key === "Tab") {
              e.preventDefault();
              escolher(sugestoes[indice]);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setBusca(null);
            }
          }}
          className="relative block w-full resize-none bg-transparent px-2.5 py-2 text-sm break-words whitespace-pre-wrap outline-none"
        />
      </div>
      {pessoas.length > 0 && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          {ajuda ??
            "Digite @ para marcar alguém da equipe. A pessoa recebe um aviso."}
        </p>
      )}
      {sugestoes.length > 0 && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          className="absolute right-0 bottom-full left-0 z-10 mb-1 overflow-hidden rounded-md border bg-popover text-sm shadow-md"
        >
          {sugestoes.map((p, i) => (
            <li
              key={p.id}
              role="option"
              aria-selected={i === indice}
              onMouseDown={(e) => {
                e.preventDefault();
                escolher(p);
              }}
              className={`cursor-pointer px-3 py-1.5 ${i === indice ? "bg-muted" : ""}`}
            >
              {p.nome}
              {p.cliente && (
                <span className="ml-1.5 text-xs text-muted-foreground">
                  (cliente)
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Mostra o texto do comentário com as marcações "@Nome" em destaque. */
export function TextoComMencoes({
  texto,
  nomes,
}: {
  texto: string;
  nomes: string[];
}) {
  return (
    <>
      {partirMencoes(texto, nomes).map((t, i) =>
        t.mencao ? (
          <strong key={i} className={`${ESTILO_MENCAO} px-0.5`}>
            {t.trecho}
          </strong>
        ) : (
          <span key={i}>{t.trecho}</span>
        ),
      )}
    </>
  );
}
