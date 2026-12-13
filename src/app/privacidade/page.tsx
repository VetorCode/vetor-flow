import type { Metadata } from "next";
import { DocumentoLegal, POLITICA_DE_PRIVACIDADE } from "@/lib/documentos-legais";

export const metadata: Metadata = { title: "Política de privacidade" };

export default function PrivacidadePage() {
  return (
    <DocumentoLegal
      titulo="Política de privacidade"
      secoes={POLITICA_DE_PRIVACIDADE}
      outro={{ href: "/termos", rotulo: "Termos de uso" }}
    />
  );
}
