import type { Metadata } from "next";
import { DocumentoLegal, TERMOS_DE_USO } from "@/lib/documentos-legais";

export const metadata: Metadata = { title: "Termos de uso" };

export default function TermosPage() {
  return (
    <DocumentoLegal
      titulo="Termos de uso"
      secoes={TERMOS_DE_USO}
      outro={{ href: "/privacidade", rotulo: "Política de privacidade" }}
    />
  );
}
