import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { CAMPOS_BRIEFING, type BriefingPeca } from "@/lib/entregas";
import { Recolhivel } from "@/components/recolhivel";
import { cn } from "@/lib/utils";
import { salvarBriefing } from "../actions";

const area =
  "min-h-20 w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30";

type Props = {
  pedidoId: string;
  pecaId: string;
  peca: string;
  briefing: BriefingPeca | null;
  /** O briefing do pedido, escrito na abertura (aparece como ponto de partida). */
  doPedido: { objetivo: string | null; briefing: string | null };
  podeEditarBriefing: boolean;
  podeEditarConteudo: boolean;
  /** A etapa de briefing/conteúdo está em andamento: abre o formulário já aberto. */
  briefingEmAndamento: boolean;
  conteudoEmAndamento: boolean;
  mostrarConteudo: boolean;
  referencias?: React.ReactNode;
};

/** Briefing da peça em leitura clara, com o formulário de quem preenche logo abaixo. */
export function BriefingDaPeca({
  pedidoId,
  pecaId,
  peca,
  briefing,
  doPedido,
  podeEditarBriefing,
  podeEditarConteudo,
  briefingEmAndamento,
  conteudoEmAndamento,
  mostrarConteudo,
  referencias,
}: Props) {
  const preenchidos = CAMPOS_BRIEFING.filter((c) =>
    (briefing?.[c.chave] ?? "").trim(),
  );
  const conteudo = (briefing?.conteudo ?? "").trim();
  return (
    <div className="flex flex-col gap-4 border-b bg-muted/30 px-5 py-4">
      <Recolhivel
        titulo="Briefing da peça"
        resumo={
          preenchidos.length
            ? (briefing?.[preenchidos[0].chave] ?? "").split("\n")[0]
            : null
        }
      >
        {preenchidos.length > 0 ? (
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {preenchidos.map((c) => (
              <div
                key={c.chave}
                className={cn(
                  c.chave === "objetivo" ||
                    c.chave === "mensagem_principal" ||
                    c.chave === "headline" ||
                    c.chave === "texto_card"
                    ? "sm:col-span-2"
                    : undefined,
                )}
              >
                <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {c.rotulo}
                </dt>
                <dd className="mt-0.5 text-sm whitespace-pre-wrap">
                  {briefing?.[c.chave]}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">
            O atendimento ainda não preencheu o briefing desta peça.
            {(doPedido.objetivo || doPedido.briefing) &&
              " Veja acima o que o cliente pediu no pedido."}
          </p>
        )}
      </Recolhivel>

      {podeEditarBriefing && (
        <details
          open={briefingEmAndamento}
          className="rounded-lg border bg-card"
        >
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium">
            {preenchidos.length ? "Editar briefing" : "Preencher briefing"}
          </summary>
          <FormAcao
            acao={salvarBriefing}
            mostrarOk
            className="flex flex-col gap-3 border-t p-4"
          >
            <input type="hidden" name="pedido_id" value={pedidoId} />
            <input type="hidden" name="peca_id" value={pecaId} />
            <input type="hidden" name="secao" value="briefing" />
            {!preenchidos.length &&
              (doPedido.objetivo || doPedido.briefing) && (
                <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
                  <strong>O cliente pediu:</strong>{" "}
                  {[doPedido.objetivo, doPedido.briefing]
                    .filter(Boolean)
                    .join(" — ")
                    .slice(0, 400)}
                </p>
              )}
            {CAMPOS_BRIEFING.map((c) => (
              <div key={c.chave} className="flex flex-col gap-1">
                <label
                  htmlFor={`b-${pecaId}-${c.chave}`}
                  className="text-sm font-medium"
                >
                  {c.rotulo}
                  {c.obrigatorio && (
                    <span className="ml-1 text-xs font-normal text-destructive">
                      obrigatório
                    </span>
                  )}
                </label>
                <textarea
                  id={`b-${pecaId}-${c.chave}`}
                  name={c.chave}
                  defaultValue={briefing?.[c.chave] ?? ""}
                  maxLength={3000}
                  rows={c.obrigatorio ? 3 : 2}
                  placeholder={c.ajuda}
                  aria-label={`${c.rotulo} de ${peca}`}
                  className={area}
                />
              </div>
            ))}
            <div>
              <BotaoEnviar>Salvar briefing</BotaoEnviar>
            </div>
          </FormAcao>
        </details>
      )}

      {referencias}

      {mostrarConteudo && (
        <div>
          <Recolhivel
            titulo="Legenda do post"
            resumo={conteudo ? conteudo.split("\n")[0] : null}
          >
            {conteudo ? (
              <p className="rounded-lg border-2 border-primary/40 bg-card px-3 py-2.5 text-sm whitespace-pre-wrap">
                {conteudo}
              </p>
            ) : (
              <p className="text-sm text-muted-foreground">
                A legenda ainda não foi escrita.
              </p>
            )}
          </Recolhivel>
          {podeEditarConteudo && (
            <details
              open={conteudoEmAndamento}
              className="mt-2 rounded-lg border-2 border-primary/40 bg-card"
            >
              <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium">
                {conteudo
                  ? "Editar legenda do post"
                  : "Escrever a legenda do post"}
              </summary>
              <FormAcao
                acao={salvarBriefing}
                mostrarOk
                className="flex flex-col gap-3 border-t p-4"
              >
                <input type="hidden" name="pedido_id" value={pedidoId} />
                <input type="hidden" name="peca_id" value={pecaId} />
                <input type="hidden" name="secao" value="conteudo" />
                <label htmlFor={`c-${pecaId}`} className="text-sm font-medium">
                  Legenda do post
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    É o texto que acompanha a arte quando for publicada. Se a
                    peça for vídeo, escreva aqui também o roteiro.
                  </span>
                </label>
                <textarea
                  id={`c-${pecaId}`}
                  name="conteudo"
                  defaultValue={briefing?.conteudo ?? ""}
                  maxLength={20000}
                  rows={8}
                  placeholder="Escreva a legenda como vai ser postada"
                  className={area}
                />
                <div>
                  <BotaoEnviar>Salvar legenda</BotaoEnviar>
                </div>
              </FormAcao>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
