import Link from "next/link";
import { Bell, Settings } from "lucide-react";
import { Marca, MarcaDaAgencia } from "@/components/marca";

/** Cabeçalho do celular: marca, sino e conta. A navegação fica na barra de baixo. */
export function TopoMobile({
  equipe,
  naoLidas,
  agencia,
  logoAgencia = null,
}: {
  equipe: boolean;
  naoLidas: number;
  /** Nome da agência do cliente (marca branca no portal). */
  agencia?: string;
  logoAgencia?: string | null;
}) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b bg-card/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
      <div className="flex h-14 flex-1 items-center">
        {!equipe && agencia ? (
          <MarcaDaAgencia nome={agencia} logo={logoAgencia} altura={32} />
        ) : (
          <Marca largura={110} />
        )}
      </div>
      {equipe && (
        <Link
          href="/notificacoes"
          aria-label={
            naoLidas ? `Notificações, ${naoLidas} novas` : "Notificações"
          }
          className="relative flex size-11 items-center justify-center rounded-full text-muted-foreground active:bg-muted"
        >
          <Bell className="size-5" aria-hidden="true" />
          {naoLidas ? (
            <span className="absolute top-1.5 right-1.5 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-semibold text-primary-foreground">
              {naoLidas > 99 ? "99+" : naoLidas}
            </span>
          ) : null}
        </Link>
      )}
      <Link
        href="/minha-conta"
        aria-label="Minha conta"
        className="flex size-11 items-center justify-center rounded-full text-muted-foreground active:bg-muted"
      >
        <Settings className="size-5" aria-hidden="true" />
      </Link>
    </header>
  );
}
