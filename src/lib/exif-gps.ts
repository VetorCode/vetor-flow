/**
 * Lê as coordenadas GPS gravadas na foto (metadados EXIF de um JPEG).
 * Devolve { latitude, longitude } ou null quando a foto não traz localização.
 */
export type Coordenadas = { latitude: number; longitude: number };

const BYTES_DO_TIPO: Record<number, number> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  7: 1,
  9: 4,
  10: 8,
};

export function gpsDoJpeg(buffer: ArrayBuffer): Coordenadas | null {
  try {
    return lerGps(new DataView(buffer));
  } catch {
    return null; // arquivo truncado ou fora do padrão: sem localização
  }
}

export async function extrairGps(arquivo: Blob): Promise<Coordenadas | null> {
  return gpsDoJpeg(await arquivo.arrayBuffer());
}

function lerGps(v: DataView): Coordenadas | null {
  if (v.byteLength < 8 || v.getUint16(0) !== 0xffd8) return null; // só JPEG traz EXIF

  let pos = 2;
  let base = -1;
  while (pos + 4 <= v.byteLength) {
    if (v.getUint8(pos) !== 0xff) return null;
    const marcador = v.getUint8(pos + 1);
    if (marcador === 0xd8 || (marcador >= 0xd0 && marcador <= 0xd7)) {
      pos += 2;
      continue;
    }
    if (marcador === 0xda) return null; // começou a imagem: não há EXIF
    const tamanho = v.getUint16(pos + 2);
    if (
      marcador === 0xe1 &&
      tamanho >= 8 &&
      v.getUint32(pos + 4) === 0x45786966
    ) {
      base = pos + 10; // pula "Exif\0\0"
      break;
    }
    pos += 2 + tamanho;
  }
  if (base < 0 || base + 8 > v.byteLength) return null;

  const le = v.getUint16(base) === 0x4949; // "II" = little-endian
  if (v.getUint16(base + 2, le) !== 0x2a) return null;
  const ifd0 = base + v.getUint32(base + 4, le);

  const entradas = (inicio: number) => {
    const total = v.getUint16(inicio, le);
    const mapa: Record<number, number> = {};
    for (let i = 0; i < total; i++)
      mapa[v.getUint16(inicio + 2 + i * 12, le)] = inicio + 2 + i * 12;
    return mapa;
  };

  const valor = (e: number | undefined): string | number[] | null => {
    if (e === undefined) return null;
    const tipo = v.getUint16(e + 2, le);
    const contagem = v.getUint32(e + 4, le);
    const bytes = (BYTES_DO_TIPO[tipo] ?? 1) * contagem;
    const off = bytes <= 4 ? e + 8 : base + v.getUint32(e + 8, le);
    if (tipo === 2) {
      let texto = "";
      for (let i = 0; i < contagem; i++)
        texto += String.fromCharCode(v.getUint8(off + i));
      return texto.replace(/\0+$/, "");
    }
    if (tipo === 5) {
      return Array.from({ length: contagem }, (_, i) => {
        const den = v.getUint32(off + i * 8 + 4, le);
        return den === 0 ? 0 : v.getUint32(off + i * 8, le) / den;
      });
    }
    return null;
  };

  const ponteiroGps = entradas(ifd0)[0x8825];
  if (ponteiroGps === undefined) return null;
  const gps = entradas(base + v.getUint32(ponteiroGps + 8, le));
  const lat = valor(gps[0x0002]);
  const refLat = valor(gps[0x0001]);
  const lon = valor(gps[0x0004]);
  const refLon = valor(gps[0x0003]);
  if (
    !Array.isArray(lat) ||
    !Array.isArray(lon) ||
    typeof refLat !== "string" ||
    typeof refLon !== "string"
  )
    return null;

  const decimal = (g: number[], negativo: boolean) => {
    const total = (g[0] ?? 0) + (g[1] ?? 0) / 60 + (g[2] ?? 0) / 3600;
    return Number((negativo ? -total : total).toFixed(6));
  };
  const latitude = decimal(lat, refLat.toUpperCase().startsWith("S"));
  const longitude = decimal(lon, refLon.toUpperCase().startsWith("W"));
  if (latitude === 0 && longitude === 0) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

/** Endereço do mapa para conferir o ponto onde a foto foi tirada. */
export function linkDoMapa(c: Coordenadas): string {
  return `https://www.google.com/maps?q=${c.latitude},${c.longitude}`;
}
