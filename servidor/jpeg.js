// Segunda limpeza das fotos, no servidor: tira localização, dados do aparelho e comentários de um JPEG,
// e o que vier depois do fim da imagem. Devolve null se o arquivo não for um JPEG inteiro.
export function limparJpeg(b) {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const partes = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1], tam = (b[i + 2] << 8) | b[i + 3], fim = i + 2 + tam;
    if (tam < 2 || fim > b.length) return null;
    // APP1 a APP13, APP15 e comentários saem. APP0 e APP14 dizem como ler as cores.
    if (!((m >= 0xe1 && m <= 0xed) || m === 0xef || m === 0xfe)) partes.push(b.subarray(i, fim));
    i = fim;
    if (m === 0xda) {
      let f = b.length - 2;
      for (f = i; f < b.length - 1; f++) if (b[f] === 0xff && b[f + 1] === 0xd9) break;
      if (f >= b.length - 1) return null;
      partes.push(b.subarray(i, f + 2));
      const saida = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
      let o = 0;
      for (const p of partes) { saida.set(p, o); o += p.length; }
      return saida;
    }
  }
  return null;
}
