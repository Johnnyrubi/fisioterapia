// Modo claro e noturno. Roda antes de a página aparecer, para não piscar.
// A escolha vale para este navegador; sem escolha, segue o aparelho.
(() => {
  const raiz = document.documentElement, noite = matchMedia('(prefers-color-scheme: dark)');
  let escolha = 'auto';
  try { escolha = localStorage.getItem('tema') || 'auto'; } catch { /* navegador sem armazenamento */ }
  if (!['auto', 'claro', 'escuro'].includes(escolha)) escolha = 'auto';
  function aplicar() {
    const externo = { dark: 'escuro', light: 'claro' }[raiz.dataset.theme];
    const tema = escolha !== 'auto' ? escolha : externo ?? (noite.matches ? 'escuro' : 'claro');
    if (raiz.dataset.tema === tema) return;
    raiz.dataset.tema = tema;
    dispatchEvent(new Event('tema'));
  }
  noite.addEventListener('change', aplicar);
  new MutationObserver(aplicar).observe(raiz, { attributes: true, attributeFilter: ['data-theme'] });
  window.Tema = {
    get escolha() { return escolha; },
    get escuro() { return raiz.dataset.tema === 'escuro'; },
    mudar(nova) {
      escolha = nova;
      try { localStorage.setItem('tema', nova); } catch { /* vale só até recarregar */ }
      aplicar();
    },
  };
  aplicar();
})();
