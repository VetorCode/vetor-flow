import { CalendarClock } from "lucide-react";
import { BotaoEnviar, FormAcao } from "@/components/form-acao";
import { Input } from "@/components/ui/input";
import { salvarAgendamento } from "./actions";

export type Agendamento = {
  ativo: boolean;
  dia_do_mes: number;
  pdf_formato: string;
  avisar_portal: boolean;
  enviar_email: boolean;
  emails_extras: string[];
} | null;

const caixa = "flex items-start gap-2.5 text-sm";

/** Configura o envio automático do relatório do mês anterior deste cliente. */
export function Recorrencia({
  clienteId,
  atual,
}: {
  clienteId: string;
  atual: Agendamento;
}) {
  return (
    <section
      aria-labelledby="recorrencia"
      className="flex flex-col gap-4 rounded-xl border bg-card p-5"
    >
      <header className="flex items-start gap-3">
        <CalendarClock
          className="mt-0.5 size-5 shrink-0 text-primary"
          aria-hidden="true"
        />
        <div>
          <h2 id="recorrencia" className="text-[15px] font-semibold">
            Envio automático
          </h2>
          <p className="text-[13px] text-muted-foreground">
            Todo mês, no dia escolhido, o sistema fecha o relatório do mês
            anterior, avisa o cliente no portal e manda o PDF por e-mail.
          </p>
        </div>
      </header>

      <FormAcao
        acao={salvarAgendamento}
        mostrarOk
        className="flex flex-col gap-4"
      >
        <input type="hidden" name="cliente_id" value={clienteId} />

        <label className={caixa}>
          <input
            type="checkbox"
            name="ativo"
            defaultChecked={atual?.ativo ?? true}
            className="mt-0.5 size-4"
          />
          <span>
            <strong className="font-medium">Ligado</strong>
            <span className="block text-[13px] text-muted-foreground">
              Desmarque para pausar sem perder as escolhas abaixo.
            </span>
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="dia" className="text-sm font-medium">
              Dia do mês
            </label>
            <Input
              id="dia"
              name="dia_do_mes"
              type="number"
              min={1}
              max={28}
              required
              defaultValue={atual?.dia_do_mes ?? 1}
            />
            <span className="text-[12px] text-muted-foreground">
              De 1 a 28, para valer em todos os meses.
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pdf" className="text-sm font-medium">
              Formato do PDF no e-mail
            </label>
            <select
              id="pdf"
              name="pdf_formato"
              defaultValue={atual?.pdf_formato ?? "vertical"}
              className="h-10 rounded-md border border-input bg-card px-3 text-sm"
            >
              <option value="vertical">Vertical (retrato)</option>
              <option value="horizontal">Horizontal (paisagem)</option>
            </select>
          </div>
        </div>

        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-1 text-sm font-medium">Como avisar</legend>
          <label className={caixa}>
            <input
              type="checkbox"
              name="avisar_portal"
              defaultChecked={atual?.avisar_portal ?? true}
              className="mt-0.5 size-4"
            />
            <span>
              Avisar no portal de quem pode ver resultados
              <span className="block text-[13px] text-muted-foreground">
                Aparece um aviso: “O relatório de novembro está disponível”.
              </span>
            </span>
          </label>
          <label className={caixa}>
            <input
              type="checkbox"
              name="enviar_email"
              defaultChecked={atual?.enviar_email ?? true}
              className="mt-0.5 size-4"
            />
            <span>
              Enviar o PDF por e-mail
              <span className="block text-[13px] text-muted-foreground">
                Vai para quem do cliente pode ver resultados e para os e-mails
                extras.
              </span>
            </span>
          </label>
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="extras" className="text-sm font-medium">
            E-mails extras (opcional)
          </label>
          <textarea
            id="extras"
            name="emails_extras"
            rows={2}
            defaultValue={(atual?.emails_extras ?? []).join("\n")}
            placeholder="diretoria@cliente.com.br"
            className="rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
          />
          <span className="text-[12px] text-muted-foreground">
            Um por linha, até 5. Recebem o PDF mesmo sem acesso ao portal.
          </span>
        </div>

        <div>
          <BotaoEnviar>Salvar envio automático</BotaoEnviar>
        </div>
      </FormAcao>
      <p className="text-[12px] text-muted-foreground">
        WhatsApp ainda não está disponível. Enquanto isso, baixe o PDF acima e
        envie pelo seu atendimento.
      </p>
    </section>
  );
}
