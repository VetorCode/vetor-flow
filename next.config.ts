import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // as fontes do PDF são lidas do disco em tempo de execução
  outputFileTracingIncludes: {
    "/api/relatorios/pdf": [
      "./node_modules/@fontsource/inter/files/inter-latin-*-normal.woff",
    ],
  },
  partialPrefetching: true,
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
