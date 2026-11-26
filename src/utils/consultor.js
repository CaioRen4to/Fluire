export const LIMITE_FOTO_BYTES = 5 * 1024 * 1024;
export const LIMITE_AUDIO_BYTES = 5 * 1024 * 1024;
export const LIMITE_ITENS_LOTE = 50;
export const LIMITE_SEGUNDOS_AUDIO_RAPIDO = 6;
export const LIMITE_SILENCIO_AUDIO_MS = 5000;
export const TEMPO_INATIVIDADE_SESSAO_MS = 60 * 1000;
export const TTL_SESSAO_24H_MS = 24 * 60 * 60 * 1000;
export const LIMITE_MENSAGEM = 6000;
export const TIPOS_FOTO = ['image/jpeg', 'image/png', 'image/webp'];

export function deveFinalizarPorSilencio(ultimoSomMs, agoraMs = Date.now(), limiteMs = LIMITE_SILENCIO_AUDIO_MS) {
  if (!ultimoSomMs || typeof ultimoSomMs !== 'number') return false;
  return (agoraMs - ultimoSomMs) > limiteMs;
}

export function gerarTituloSessao(mensagens = [], proposta = null) {
  const primeiraUsuario = (mensagens || []).find(m => m && m.autor === 'usuario' && typeof m.texto === 'string' && m.texto.trim());
  const base = primeiraUsuario
    ? primeiraUsuario.texto.replace(/\[Foto enviada\]/g, '').trim()
    : (proposta?.explicacao || 'Conversa com a FluirIA');
  const limpo = base.replace(/\s+/g, ' ').trim() || 'Conversa com a FluirIA';
  return limpo.length > 42 ? `${limpo.slice(0, 42)}…` : limpo;
}

export function filtrarSessoes24h(sessoes, agoraMs = Date.now()) {
  if (!Array.isArray(sessoes)) return [];
  const corte = agoraMs - TTL_SESSAO_24H_MS;
  return sessoes
    .filter(s => s && typeof s.id === 'string' && typeof s.atualizadoEm === 'number' && s.atualizadoEm >= corte && ((Array.isArray(s.mensagens) && s.mensagens.length > 0) || s.proposta))
    .sort((a, b) => b.atualizadoEm - a.atualizadoEm)
    .slice(0, 20);
}

export function formatarDuracaoAudio(segundos) {
  const total = Math.max(0, Math.floor(Number(segundos) || 0));
  const min = Math.floor(total / 60);
  const seg = String(total % 60).padStart(2, '0');
  return `${min}:${seg}`;
}

export function escolherRotaAudio({ duracaoSegundos = 0, suportaWebSpeech = false, transcricaoNativa = '' } = {}) {
  const textoLimpo = String(transcricaoNativa ?? '').trim();
  if (!suportaWebSpeech) return 'whisper';
  if (duracaoSegundos > LIMITE_SEGUNDOS_AUDIO_RAPIDO) return 'whisper';
  if (!textoLimpo) return 'whisper';
  return 'web_speech';
}

export function validarFoto(arquivo) {
  if (!arquivo || !TIPOS_FOTO.includes(arquivo.type)) return 'Escolha uma foto JPEG, PNG ou WebP.';
  if (!arquivo.size || arquivo.size > LIMITE_FOTO_BYTES) return 'A foto deve ter até 5 MB e não pode estar vazia.';
  return '';
}

export function prepararHistorico(mensagens) {
  const historico = [];
  let restante = 12000;
  for (const item of mensagens.slice().reverse()) {
    if (historico.length === 12 || restante === 0) break;
    if (!['usuario', 'consultor'].includes(item.autor) || typeof item.texto !== 'string') continue;
    const texto = item.texto.trim().slice(0, Math.min(LIMITE_MENSAGEM, restante));
    if (!texto) continue;
    historico.unshift({ autor: item.autor, texto });
    restante -= texto.length;
  }
  return historico;
}

export function normalizarAlunos(alunos) {
  return alunos.map(aluno => ({
    nome: String(aluno.nome ?? '').trim(),
    email: String(aluno.email ?? '').trim(),
    telefone: String(aluno.telefone ?? '').trim(),
  }));
}

export function validarAlunos(alunos) {
  if (!Array.isArray(alunos) || alunos.length < 1 || alunos.length > LIMITE_ITENS_LOTE) {
    return `Revise entre 1 e ${LIMITE_ITENS_LOTE} alunos por vez.`;
  }
  const emails = new Set();
  const telefones = new Set();
  for (const [indice, aluno] of normalizarAlunos(alunos).entries()) {
    const prefixo = `Aluno ${indice + 1}: `;
    if (!aluno.nome || aluno.nome.length > 200 || Array.from(aluno.nome).some(ch => ch.charCodeAt(0) <= 0x1f)) {
      return prefixo + 'informe o nome (até 200 caracteres, sem caracteres de controle).';
    }
    if (aluno.email) {
      if (aluno.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(aluno.email)) {
        return prefixo + 'informe um e-mail válido.';
      }
      const email = aluno.email.toLowerCase();
      if (emails.has(email)) return prefixo + 'e-mail repetido nesta lista.';
      emails.add(email);
    }
    if (aluno.telefone) {
      const digitos = aluno.telefone.replace(/\D/g, '');
      if (aluno.telefone.length > 30 || !/^\+?[0-9 ()\-.]+$/.test(aluno.telefone) || digitos.length < 8 || digitos.length > 15) {
        return prefixo + 'informe um telefone válido.';
      }
      if (telefones.has(digitos)) return prefixo + 'telefone repetido nesta lista.';
      telefones.add(digitos);
    }
  }
  return '';
}

export const ACOES_PROPOSTA = [
  'cadastrar_alunos',
  'atualizar_aluno',
  'remover_aluno',
  'consultar_alunos',
  'consultar_turmas',
  'consultar_agenda',
  'criar_turma',
  'atualizar_turma',
  'remover_turma',
  'consultar_financeiro',
  'vincular_plano',
  'registrar_pagamento',
  'gerar_relatorio',
  'matricular_alunos',
  'executar_lote',
];

function escaparHtml(valor) {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function imprimirRelatorioConsultor(relatorio) {
  if (!relatorio || typeof window === 'undefined') return;
  const janela = window.open('', '_blank', 'width=900,height=720');
  if (!janela) return;

  const kpisHtml = (relatorio.indicadores || []).map(ind => `
    <div class="kpi">
      <span class="kpi-label">${escaparHtml(ind.rotulo)}</span>
      <strong class="kpi-val">${escaparHtml(ind.valor)}</strong>
      ${ind.detalhe ? `<span class="kpi-sub">${escaparHtml(ind.detalhe)}</span>` : ''}
    </div>
  `).join('');

  const secoesHtml = (relatorio.secoes || []).map(sec => {
    const cabecalho = (sec.colunas || []).map(c => `<th>${escaparHtml(c)}</th>`).join('');
    const linhas = (sec.linhas || []).map(linha => `
      <tr>${(linha || []).map(cel => `<td>${escaparHtml(cel)}</td>`).join('')}</tr>
    `).join('');
    return `
      <section class="secao">
        <h2>${escaparHtml(sec.titulo)}</h2>
        ${linhas
          ? `<table><thead><tr>${cabecalho}</tr></thead><tbody>${linhas}</tbody></table>`
          : `<p class="vazio">${escaparHtml(sec.vazio || 'Sem registros no período.')}</p>`}
      </section>
    `;
  }).join('');

  janela.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>${escaparHtml(relatorio.titulo || 'Relatório FluirIA')}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1f2937; margin: 32px; line-height: 1.45; }
    header { border-bottom: 2px solid #cbd5e1; padding-bottom: 14px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: flex-end; }
    h1 { font-size: 20px; margin: 0 0 4px 0; color: #0f172a; }
    .meta { font-size: 12px; color: #64748b; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-bottom: 24px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; background: #f8fafc; display: flex; flex-direction: column; gap: 3px; }
    .kpi-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
    .kpi-val { font-size: 20px; color: #0f172a; }
    .kpi-sub { font-size: 11px; color: #64748b; }
    .secao { margin-bottom: 24px; page-break-inside: avoid; }
    h2 { font-size: 14px; margin: 0 0 8px 0; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    .vazio { font-size: 12px; color: #64748b; font-style: italic; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escaparHtml(relatorio.titulo || 'Relatório FluirIA')}</h1>
      <div class="meta">${escaparHtml(relatorio.periodo_label || '')}</div>
    </div>
    <div class="meta">Gerado em ${escaparHtml(relatorio.gerado_em || '')}</div>
  </header>
  ${kpisHtml ? `<div class="kpis">${kpisHtml}</div>` : ''}
  ${secoesHtml}
</body>
</html>`);
  janela.document.close();
  janela.focus();
  setTimeout(() => janela.print(), 250);
}

export const SECOES_LOTE = [
  'alunos_cadastrar',
  'alunos_atualizar',
  'alunos_remover',
  'turmas_criar',
  'turmas_atualizar',
  'turmas_remover',
  'matriculas',
  'planos_vincular',
  'pagamentos_registrar',
];

export function contarItensLote(dados) {
  if (!dados || typeof dados !== 'object') return 0;
  return SECOES_LOTE.reduce((total, chave) => (
    total + (Array.isArray(dados[chave]) ? dados[chave].length : 0)
  ), 0);
}

export function validarProposta(proposta) {
  if (!proposta || typeof proposta.id !== 'string' || !proposta.id) return false;
  const tipo = proposta.tipo_acao || 'cadastrar_alunos';
  if (!ACOES_PROPOSTA.includes(tipo)) return false;
  if (tipo === 'cadastrar_alunos') {
    return Array.isArray(proposta.alunos) && proposta.alunos.length > 0 && proposta.alunos.length <= LIMITE_ITENS_LOTE
      && proposta.alunos.every(aluno => aluno && ['nome', 'email', 'telefone'].every(campo => aluno[campo] == null || typeof aluno[campo] === 'string'));
  }
  return Boolean(proposta.dados && typeof proposta.dados === 'object' && !Array.isArray(proposta.dados));
}
