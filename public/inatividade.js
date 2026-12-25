// Encerra a sessão quando ninguém usa o sistema: a tela da recepção não fica
// aberta com dados de pacientes. Tempos em config.js.
export function criarVigia({ limite, aviso, agora = Date.now, aoAvisar, aoEncerrar }) {
  let ultimo = 0, ativo = false, avisado = false;
  return {
    iniciar() { ultimo = agora(); ativo = true; avisado = false; },
    parar() { ativo = false; },
    /** Uso normal da tela. Depois do aviso, só "continuar" vale. */
    tocar() { if (ativo && !avisado && agora() - ultimo < limite - aviso) ultimo = agora(); },
    continuar() { if (ativo && agora() - ultimo < limite) { ultimo = agora(); avisado = false; } },
    /** Chamado de tempos em tempos e quando a aba volta a aparecer. */
    verificar() {
      if (!ativo) return;
      const parado = agora() - ultimo;
      if (parado >= limite) { ativo = false; aoEncerrar(); }
      else if (parado >= limite - aviso && !avisado) { avisado = true; aoAvisar(); }
    },
  };
}
