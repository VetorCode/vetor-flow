import type { NextConfig } from "next";

const PDF_ARQUIVOS = [
  "./public/marca/vetor-flow.png",
  "./public/marca/vetor-flow-branco.png",
  "./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff",
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // as fontes do PDF são lidas do disco em tempo de execução
  outputFileTracingIncludes: {
    "/api/relatorios/pdf": PDF_ARQUIVOS,
    "/api/cron/relatorios": PDF_ARQUIVOS,
  },
  partialPrefetching: true,
  experimental: {
    // logos da agência sobem pelo formulário (a Vercel aceita até 4,5 MB por envio)
    serverActions: { bodySizeLimit: "4mb" },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
