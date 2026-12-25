// A coluna da marca: vértebras em forma de pétalas ao longo de uma curva.
// "curva" vai de 1 (postura torta) a 0 (alinhada).
const NS = 'http://www.w3.org/2000/svg';
const N = 11;

function vertebra(i) {
  const g = document.createElementNS(NS, 'g');
  g.innerHTML =
    '<path class="petala" d="M10 0C40-44 104-46 128-14C108 24 48 32 10 8Z"/>' +
    '<path class="petala" d="M-10 0C-40-44-104-46-128-14C-108 24-48 32-10 8Z"/>' +
    '<path class="nervura" d="M34-6C60-20 86-22 106-15M-34-6C-60-20-86-22-106-15"/>' +
    '<rect class="corpo" x="-27" y="-21" width="54" height="42" rx="17"/>';
  g.setAttribute('class', i % 2 ? 'v par' : 'v');
  return g;
}

export function criarColuna(svg) {
  const vs = Array.from({ length: N }, (_, i) => svg.appendChild(vertebra(i)));
  const calma = matchMedia('(prefers-reduced-motion: reduce)');
  let atual = 1, alvo = 1, quadro = 0;
  function desenhar() {
    const x = t => 300 + atual * (150 * Math.sin(t * 5.4 - 0.5)) + (1 - atual) * 26 * Math.sin(t * 6.1);
    vs.forEach((g, i) => {
      const t = i / (N - 1), y = 40 + 860 * (0.82 * t + 0.18 * t * t);
      const inclina = Math.atan2(x(t + 0.01) - x(t - 0.01), 0.02 * 860) * -57.3;
      g.setAttribute('transform', `translate(${x(t).toFixed(1)} ${y.toFixed(1)}) rotate(${inclina.toFixed(1)}) scale(${(0.72 + 0.62 * t).toFixed(2)})`);
    });
  }
  function passo() {
    atual += (alvo - atual) * 0.07;
    if (Math.abs(alvo - atual) < 0.002) atual = alvo;
    desenhar();
    quadro = atual === alvo ? 0 : requestAnimationFrame(passo);
  }
  desenhar();
  return curva => {
    alvo = curva;
    if (calma.matches) { atual = curva; desenhar(); }
    else if (!quadro) quadro = requestAnimationFrame(passo);
  };
}
