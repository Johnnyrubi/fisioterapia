// Página inicial: a coluna começa torta e se alinha conforme a pessoa rola a página.
import { criarColuna } from './coluna.js';

const alinhar = criarColuna(document.querySelector('#coluna'));
const seguir = () => alinhar(Math.max(0, 1 - scrollY / 420));
addEventListener('scroll', seguir, { passive: true });
seguir();

const botao = document.querySelector('.tema');
const rotular = () => { botao.title = Tema.escuro ? 'Usar modo claro' : 'Usar modo noturno'; botao.setAttribute('aria-label', botao.title); };
botao.onclick = () => Tema.mudar(Tema.escuro ? 'claro' : 'escuro');
addEventListener('tema', rotular);
rotular();
