import type * as OpenCV from "@techstark/opencv-js";
import { recorteQuadrado } from "./assinatura-recorte";

const MODELO = "haarcascade_frontalface_alt2.xml";
const TAMANHO_FOTO = 200;
type Detector = { cv: typeof OpenCV; classificador: OpenCV.CascadeClassifier };
let detector: Promise<Detector> | undefined;

async function carregarOpenCV() {
  const janela = window as Window & { cv?: typeof OpenCV | PromiseLike<typeof OpenCV> };
  if (!janela.cv) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "/assinatura/opencv/runtime.js?v=4.11.0";
      const prazo = window.setTimeout(() => {
        script.remove();
        reject(new Error("Tempo de carregamento do OpenCV excedido."));
      }, 12000);
      script.onload = () => { window.clearTimeout(prazo); resolve(); };
      script.onerror = () => { window.clearTimeout(prazo); script.remove(); reject(new Error("Falha ao carregar OpenCV.")); };
      document.head.append(script);
    });
  }
  const cv = await janela.cv;
  if (!cv?.Mat) throw new Error("Falha ao inicializar OpenCV.");
  return cv;
}

async function carregarDetector(): Promise<Detector> {
  const [cv, resposta] = await Promise.all([
    carregarOpenCV(),
    fetch(`/assinatura/opencv/${MODELO}`, { signal: AbortSignal.timeout(8000) }),
  ]);
  if (!resposta.ok) throw new Error("O modelo de rosto não carregou.");
  cv.FS_createDataFile("/", MODELO, new Uint8Array(await resposta.arrayBuffer()), true, false, false);
  const classificador = new cv.CascadeClassifier();
  if (!classificador.load(MODELO)) {
    classificador.delete();
    throw new Error("O modelo de rosto não pôde ser inicializado.");
  }
  return { cv, classificador };
}

function detectarRosto(pixels: ImageData, { cv, classificador }: Detector) {
  const entrada = cv.matFromImageData(pixels);
  const cinza = new cv.Mat();
  const rostos = new cv.RectVector();
  try {
    cv.cvtColor(entrada, cinza, cv.COLOR_RGBA2GRAY);
    cv.equalizeHist(cinza, cinza);
    classificador.detectMultiScale(cinza, rostos, 1.1, 5, 0, new cv.Size(24, 24));
    let maior: ReturnType<typeof rostos.get> | undefined;
    for (let i = 0; i < rostos.size(); i++) {
      const rosto = rostos.get(i);
      if (!maior || rosto.width * rosto.height > maior.width * maior.height) maior = rosto;
    }
    return maior;
  } finally {
    rostos.delete();
    cinza.delete();
    entrada.delete();
  }
}

export async function enquadrarFotoDaAssinatura(arquivo: File) {
  const imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  try {
    const analise = document.createElement("canvas");
    const escala = Math.min(1, 512 / Math.max(imagem.width, imagem.height));
    analise.width = Math.max(1, Math.round(imagem.width * escala));
    analise.height = Math.max(1, Math.round(imagem.height * escala));
    const contexto = analise.getContext("2d", { willReadFrequently: true });
    if (!contexto) throw new Error("O navegador não conseguiu abrir a imagem.");
    contexto.drawImage(imagem, 0, 0, analise.width, analise.height);

    let enquadramento: "rosto" | "central" | "indisponivel" = "central";
    let recorte = recorteQuadrado(imagem.width, imagem.height);
    try {
      detector ??= carregarDetector().catch((erro: unknown) => {
        detector = undefined;
        throw erro;
      });
      const rosto = detectarRosto(contexto.getImageData(0, 0, analise.width, analise.height), await detector);
      if (rosto) {
        const proporcaoX = imagem.width / analise.width;
        const proporcaoY = imagem.height / analise.height;
        recorte = recorteQuadrado(imagem.width, imagem.height, {
          x: rosto.x * proporcaoX, y: rosto.y * proporcaoY,
          width: rosto.width * proporcaoX, height: rosto.height * proporcaoY,
        });
        enquadramento = "rosto";
      }
    } catch {
      enquadramento = "indisponivel";
    }

    const saida = document.createElement("canvas");
    saida.width = saida.height = TAMANHO_FOTO;
    const desenho = saida.getContext("2d");
    if (!desenho) throw new Error("O navegador não conseguiu recortar a imagem.");
    desenho.drawImage(imagem, recorte.x, recorte.y, recorte.lado, recorte.lado, 0, 0, TAMANHO_FOTO, TAMANHO_FOTO);
    const png = await new Promise<Blob>((resolve, reject) => {
      saida.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Falha ao gerar a foto.")), "image/png");
    });
    return { foto: new File([png], "foto-assinatura.png", { type: "image/png" }), enquadramento };
  } finally {
    imagem.close();
  }
}
