// Saída suave de um overlay que o React já removeu: anima uma cópia inerte, sem atrasar o fechamento.
// Chame na limpeza de um layout effect, enquanto o nó ainda está no DOM.
export default function animarSaida(no) {
  if (!no || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const copia = no.cloneNode(true);
  queueMicrotask(() => {
    // Nó ainda presente: a limpeza não foi um fechamento (StrictMode).
    if (no.isConnected) return;
    copia.setAttribute('aria-hidden', 'true');
    copia.inert = true;
    copia.classList.add('overlay-saindo');
    copia.querySelectorAll('[id], [role]').forEach((el) => { el.removeAttribute('id'); el.removeAttribute('role'); });
    document.body.appendChild(copia);
    setTimeout(() => copia.remove(), 200);
  });
}
