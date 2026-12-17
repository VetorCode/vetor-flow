type Rosto = { x: number; y: number; width: number; height: number };

export function recorteQuadrado(largura: number, altura: number, rosto?: Rosto) {
  const ladoMaximo = Math.min(largura, altura);
  const limitar = (valor: number, maximo: number) => Math.min(Math.max(valor, 0), maximo);
  if (!rosto) {
    return { x: (largura - ladoMaximo) / 2, y: (altura - ladoMaximo) / 2, lado: ladoMaximo };
  }

  const lado = Math.min(ladoMaximo, Math.max(rosto.width, rosto.height) * 2.15);
  return {
    x: limitar(rosto.x + rosto.width / 2 - lado / 2, largura - lado),
    y: limitar(rosto.y + rosto.height * 0.6 - lado / 2, altura - lado),
    lado,
  };
}
