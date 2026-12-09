"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CopiarLink({
  link,
  compacto = false,
}: {
  link: string;
  compacto?: boolean;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      window.prompt("Copie o link:", link);
    }
  }

  if (compacto) {
    return (
      <Button type="button" variant="outline" size="sm" onClick={copiar}>
        {copiado ? <Check /> : <Copy />}
        {copiado ? "Copiado" : "Copiar link"}
      </Button>
    );
  }

  return (
    <div className="flex gap-2">
      <input
        readOnly
        value={link}
        aria-label="Link do convite"
        onFocus={(e) => e.currentTarget.select()}
        className="h-9 min-w-0 flex-1 rounded-md border bg-card px-3 font-mono text-xs"
      />
      <Button type="button" size="sm" onClick={copiar} className="h-9">
        {copiado ? <Check /> : <Copy />}
        {copiado ? "Copiado" : "Copiar"}
      </Button>
    </div>
  );
}
