import { iconeColorido } from "@/lib/assinatura-icones";

const arquivos = new Set([
  "mail.png", "phone.png", "map.png", "url.png",
  "instagram.png", "linkedin.png", "youtube.png", "tiktok.png", "facebook.png",
]);

export async function GET(request: Request, { params }: RouteContext<"/api/assinatura-icone/[arquivo]">) {
  const { arquivo } = await params;
  const cor = new URL(request.url).searchParams.get("cor");
  if (!arquivos.has(arquivo) || !cor || !/^[0-9a-f]{6}$/.test(cor)) {
    return new Response(null, { status: 404 });
  }

  const imagem = await iconeColorido(arquivo, cor);
  return new Response(new Uint8Array(imagem), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
