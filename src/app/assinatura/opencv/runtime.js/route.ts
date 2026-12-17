import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

export function GET() {
  const arquivo = path.join(process.cwd(), "node_modules", "@techstark", "opencv-js", "dist", "opencv.js");
  const corpo = Readable.toWeb(createReadStream(arquivo)) as ReadableStream<Uint8Array>;
  return new Response(corpo, {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
