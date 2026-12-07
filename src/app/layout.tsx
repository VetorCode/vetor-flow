import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Inter servida pelo próprio app (sem depender do Google Fonts no build).
const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Vetor Flow", template: "%s · Vetor Flow" },
  description: "Pedido, produção, aprovação e entrega num só lugar.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
