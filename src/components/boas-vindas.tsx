import { headers } from "next/headers";
import { cacheLife } from "next/cache";
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  MapPin,
  Moon,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { obterSessao } from "@/lib/sessao";
import {
  climaDoCodigo,
  mensagemDoDia,
  momentoNoFuso,
  saudacaoDaHora,
  type TipoClima,
} from "@/lib/saudacao";

const ICONE_CLIMA: Record<TipoClima, LucideIcon> = {
  sol: Sun,
  noite: Moon,
  parcial: CloudSun,
  nublado: Cloud,
  neblina: CloudFog,
  garoa: CloudDrizzle,
  chuva: CloudRain,
  neve: CloudSnow,
  trovoada: CloudLightning,
};

type Clima = { temperatura: number; codigo: number; dia: boolean } | null;

/** Tempo agora numa coordenada arredondada (Open-Meteo, sem chave). Falhou: segue sem o clima. */
async function climaAgora(lat: number, lon: number): Promise<Clima> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,is_day&timezone=auto`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!resp.ok) return null;
    const dados = (await resp.json()) as {
      current?: {
        temperature_2m?: number;
        weather_code?: number;
        is_day?: number;
      };
    };
    const c = dados.current;
    if (
      !c ||
      typeof c.temperature_2m !== "number" ||
      typeof c.weather_code !== "number"
    )
      return null;
    return {
      temperatura: Math.round(c.temperature_2m),
      codigo: c.weather_code,
      dia: c.is_day !== 0,
    };
  } catch {
    return null;
  }
}

function decodificar(valor: string | null) {
  if (!valor) return null;
  try {
    return decodeURIComponent(valor);
  } catch {
    return valor;
  }
}

/**
 * Topo do painel: saudação pelo horário de quem está acessando, mensagem do dia
 * e, quando a hospedagem informa o local aproximado (pelo IP), cidade e clima.
 * Não pede permissão de localização e não guarda o local.
 */
export async function BoasVindas() {
  const { pessoa } = await obterSessao();
  const h = await headers();
  const cidade = decodificar(h.get("x-vercel-ip-city"));
  const estado = decodificar(h.get("x-vercel-ip-country-region"));
  const lat = Number(h.get("x-vercel-ip-latitude"));
  const lon = Number(h.get("x-vercel-ip-longitude"));
  const temCoordenada =
    h.get("x-vercel-ip-latitude") !== null &&
    h.get("x-vercel-ip-longitude") !== null &&
    Number.isFinite(lat) &&
    Number.isFinite(lon);
  const { hora, data } = momentoNoFuso(
    h.get("x-vercel-ip-timezone") ?? "America/Sao_Paulo",
  );
  const nome = pessoa.nome.trim().split(/\s+/)[0] || "olá";
  const clima = temCoordenada
    ? await climaAgora(Math.round(lat * 100) / 100, Math.round(lon * 100) / 100)
    : null;
  const infoClima = clima ? climaDoCodigo(clima.codigo, clima.dia) : null;
  const IconeClima = infoClima ? ICONE_CLIMA[infoClima.tipo] : null;
  const mensagem = mensagemDoDia(data);

  return (
    <section
      aria-label="Boas-vindas"
      className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 rounded-xl border bg-card p-5"
    >
      <div className="min-w-0 flex-1 basis-80">
        <h2 className="text-xl font-bold tracking-tight">
          {saudacaoDaHora(hora, nome)}
        </h2>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {mensagem.texto}
          {mensagem.ref && (
            <span className="ml-1.5 font-medium text-foreground/70">
              {mensagem.ref}
            </span>
          )}
        </p>
      </div>
      {(cidade || clima) && (
        <div className="flex flex-col items-end gap-1 text-sm text-muted-foreground">
          {cidade && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" aria-hidden="true" />
              {cidade}
              {estado ? `, ${estado}` : ""}
            </span>
          )}
          {clima && infoClima && IconeClima && (
            <span className="inline-flex items-center gap-1.5">
              <IconeClima className="size-4" aria-hidden="true" />
              {clima.temperatura}°C · {infoClima.texto}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
