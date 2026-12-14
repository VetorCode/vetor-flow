import { describe, expect, it } from "vitest";
import { gpsDoJpeg, linkDoMapa } from "./exif-gps";

/** Monta um JPEG mínimo (big-endian) só com o cabeçalho EXIF e o bloco de GPS. */
function jpegComGps(
  lat: [number, number, number],
  refLat: string,
  lon: [number, number, number],
  refLon: string,
) {
  const b: number[] = [];
  const u16 = (n: number) => b.push((n >> 8) & 255, n & 255);
  const u32 = (n: number) =>
    b.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
  b.push(0xff, 0xd8, 0xff, 0xe1);
  u16(0); // tamanho (ajustado no fim)
  b.push(0x45, 0x78, 0x69, 0x66, 0, 0); // "Exif\0\0"
  const base = b.length;
  b.push(0x4d, 0x4d); // "MM"
  u16(0x2a);
  u32(8);
  // IFD0 com 1 entrada: ponteiro do GPS (0x8825) para o deslocamento 26
  u16(1);
  u16(0x8825);
  u16(4);
  u32(1);
  u32(26);
  u32(0);
  // IFD de GPS (começa em base+26) com 4 entradas
  u16(4);
  const dadosEm = 26 + 2 + 4 * 12 + 4;
  u16(1);
  u16(2);
  u32(2);
  b.push(refLat.charCodeAt(0), 0, 0, 0);
  u16(2);
  u16(5);
  u32(3);
  u32(dadosEm);
  u16(3);
  u16(2);
  u32(2);
  b.push(refLon.charCodeAt(0), 0, 0, 0);
  u16(4);
  u16(5);
  u32(3);
  u32(dadosEm + 24);
  u32(0);
  for (const g of [...lat, ...lon]) {
    u32(g);
    u32(1);
  }
  const tamanho = b.length - 2 - 2; // depois do marcador FFE1
  b[4] = (tamanho >> 8) & 255;
  b[5] = tamanho & 255;
  b.push(0xff, 0xda);
  void base;
  return new Uint8Array(b).buffer;
}

describe("gpsDoJpeg", () => {
  it("lê latitude sul e longitude oeste em decimal", () => {
    const g = gpsDoJpeg(jpegComGps([12, 32, 44], "S", [55, 42, 39], "W"));
    expect(g?.latitude).toBeCloseTo(-12.545556, 5);
    expect(g?.longitude).toBeCloseTo(-55.710833, 5);
  });

  it("norte e leste ficam positivos", () => {
    const g = gpsDoJpeg(jpegComGps([10, 0, 0], "N", [20, 30, 0], "E"));
    expect(g).toEqual({ latitude: 10, longitude: 20.5 });
  });

  it("devolve null para arquivo que não é JPEG, vazio ou truncado", () => {
    expect(gpsDoJpeg(new Uint8Array([1, 2, 3]).buffer)).toBeNull();
    expect(gpsDoJpeg(new Uint8Array(40).buffer)).toBeNull();
    expect(
      gpsDoJpeg(jpegComGps([1, 0, 0], "N", [1, 0, 0], "E").slice(0, 30)),
    ).toBeNull();
  });

  it("monta o link do mapa", () => {
    expect(linkDoMapa({ latitude: -12.5, longitude: -55.7 })).toBe(
      "https://www.google.com/maps?q=-12.5,-55.7",
    );
  });
});
