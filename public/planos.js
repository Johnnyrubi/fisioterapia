// Planos mostrados em Minha conta. Provisórios: troque nomes, textos e preços aqui.
// "preco" vazio aparece como "Preço a definir". Ainda não existe cobrança.
export const PLANOS = [
  { id: 'essencial', nome: 'Essencial', texto: 'Para começar', preco: '' },
  { id: 'profissional', nome: 'Profissional', texto: 'Para quem atende por conta própria', preco: '' },
  { id: 'clinica', nome: 'Clínica', texto: 'Para equipes', preco: '' },
];
export const PLANO_INICIAL = PLANOS[0].id;
