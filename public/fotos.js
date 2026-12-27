// Prepara as fotos antes de guardar. Cada uma é redesenhada como JPEG novo: isso tira a
// localização e os dados do aparelho, reduz o tamanho e descarta qualquer coisa escondida no arquivo.
export const MAX_FOTOS = 6;
const MAX_ARQUIVO = 20 * 1024 * 1024;

/** Descobre o tipo pelo conteúdo. O nome e a extensão do arquivo podem mentir. */
export function reconhecer(bytes) {
  const comeca = (texto, onde = 0) => [...texto].every((c, i) => bytes[onde + i] === c.charCodeAt(0));
  if (comeca('\xff\xd8\xff')) return 'image/jpeg';
  if (comeca('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (comeca('RIFF') && comeca('WEBP', 8)) return 'image/webp';
  return '';
}

/** Medidas que cabem em "max", sem aumentar foto pequena. */
export function encaixar(largura, altura, max) {
  const e = Math.min(1, max / Math.max(largura, altura));
  return [Math.max(1, Math.round(largura * e)), Math.max(1, Math.round(altura * e))];
}

function redesenhar(imagem, max, qualidade) {
  const tela = document.createElement('canvas');
  [tela.width, tela.height] = encaixar(imagem.width, imagem.height, max);
  const c = tela.getContext('2d');
  c.fillStyle = '#fff'; // PNG transparente não fica preto
  c.fillRect(0, 0, tela.width, tela.height);
  c.drawImage(imagem, 0, 0, tela.width, tela.height);
  return new Promise((ok, erro) => tela.toBlob(b => b ? ok(b) : erro(new Error('Não foi possível ler a foto')), 'image/jpeg', qualidade));
}

/** Devolve { foto, mini } ou lança um erro com texto para a pessoa. */
export async function preparar(arquivo) {
  if (arquivo.size > MAX_ARQUIVO) throw new Error(`"${arquivo.name}" passa de 20 MB`);
  const tipo = reconhecer(new Uint8Array(await arquivo.slice(0, 16).arrayBuffer()));
  if (!tipo) throw new Error(`"${arquivo.name}" não é uma foto JPG, PNG ou WebP`);
  let imagem;
  try { imagem = await createImageBitmap(new Blob([arquivo], { type: tipo })); } catch { throw new Error(`"${arquivo.name}" está danificada`); }
  try { return { foto: await redesenhar(imagem, 1600, 0.85), mini: await redesenhar(imagem, 160, 0.8) }; } finally { imagem.close(); }
}
