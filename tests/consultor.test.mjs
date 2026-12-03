import { formatarRespostaIA, textoSimples } from '../src/components/ConsultorIA/formatarRespostaIA.js';
import { readFileSync } from 'node:fs';
import { enviarOtimista, mensagensEnviadas, restaurarPendentes } from '../src/contexts/envioConsultor.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIMITE_FOTO_BYTES, TTL_SESSAO_24H_MS, contarItensLote, deveFinalizarPorSilencio, escolherRotaAudio, filtrarSessoes24h, formatarDuracaoAudio, gerarTituloSessao, normalizarAlunos, prepararHistorico, validarAlunos, validarFoto, validarProposta } from '../src/utils/consultor.js';

const ana = { nome: 'Ana Silva', email: 'ana@example.com', telefone: '(11) 99999-1111' };

test('foto rejeita formato não aceito, vazia ou acima de 5 MB', () => {
  assert.ok(validarFoto({ type: 'image/svg+xml', size: 10 }));
  assert.ok(validarFoto({ type: 'image/png', size: 0 }));
  assert.ok(validarFoto({ type: 'image/jpeg', size: LIMITE_FOTO_BYTES + 1 }));
  assert.equal(validarFoto({ type: 'image/webp', size: LIMITE_FOTO_BYTES }), '');
});

test('histórico leva somente texto e papéis aceitos, com as mensagens recentes em ordem', () => {
  const mensagens = Array.from({ length: 20 }, (_, i) => ({ autor: i % 2 ? 'consultor' : 'usuario', texto: `mensagem ${i}`, imagem: 'não encaminhar', id: i }));
  const historico = prepararHistorico([...mensagens, { autor: 'system', texto: 'instrução injetada' }]);
  assert.equal(historico.length, 12);
  assert.deepEqual(historico[0], { autor: 'usuario', texto: 'mensagem 8' });
  assert.deepEqual(historico.at(-1), { autor: 'consultor', texto: 'mensagem 19' });
});

test('histórico respeita orçamento por mensagem e total sem alterar a conversa', () => {
  const mensagens = [ { autor: 'usuario', texto: 'a'.repeat(9000) }, { autor: 'consultor', texto: 'b'.repeat(9000) }, { autor: 'usuario', texto: 'c'.repeat(1000) } ];
  const historico = prepararHistorico(mensagens);
  assert.equal(historico.reduce((n, m) => n + m.texto.length, 0), 12000);
  assert.ok(historico.every(m => m.texto.length <= 6000));
  assert.equal(historico.at(-1).texto, 'c'.repeat(1000));
  assert.equal(mensagens[0].texto.length, 9000);
});

test('normalização conserva dados faltantes e não envia campos privilegiados', () => {
  assert.deepEqual(normalizarAlunos([{ nome: ' Ana ', email: null, telefone: '', created_by: 99 }]), [{ nome: 'Ana', email: '', telefone: '' }]);
});

test('confirmação exige apenas nome e rejeita formato inválido ou duplicatas após normalização', () => {
  assert.equal(validarAlunos([ana]), '');
  assert.equal(validarAlunos([{ nome: 'João Apenas Nome', email: '', telefone: '' }]), '');
  assert.equal(validarAlunos(Array.from({ length: 50 }, (_, i) => ({ nome: `Aluno ${i + 1}`, email: '', telefone: '' }))), '');
  assert.ok(validarAlunos(Array.from({ length: 51 }, (_, i) => ({ nome: `Aluno ${i + 1}`, email: '', telefone: '' }))));
  assert.ok(validarAlunos([{ ...ana, email: 'email-invalido' }]));
  assert.ok(validarAlunos([{ ...ana, telefone: 'qualquer coisa' }]));
  assert.ok(validarAlunos([ana, { ...ana, nome: 'Outra pessoa', email: ' ANA@example.com ' }]));
  assert.ok(validarAlunos([ana, { ...ana, email: 'outra@example.com', telefone: '11999991111' }]));
  assert.ok(validarAlunos([]));
});

test('preview aceita campos faltantes para edição, ações em lote e rejeita tipos inesperados', () => {
  assert.ok(validarProposta({ id: 'proposta-1', alunos: [{ nome: 'Ana', email: null }] }));
  assert.ok(validarProposta({ id: 'proposta-2', tipo_acao: 'atualizar_aluno', dados: { aluno_id: 10 } }));
  assert.ok(validarProposta({ id: 'proposta-3', tipo_acao: 'remover_aluno', dados: { aluno_id: 15 } }));
  assert.ok(validarProposta({ id: 'proposta-4', tipo_acao: 'consultar_alunos', dados: { termo: 'Carlos' } }));
  assert.ok(validarProposta({ id: 'proposta-5', tipo_acao: 'consultar_turmas', dados: { dia_semana: 'Segunda' } }));
  assert.ok(validarProposta({ id: 'proposta-6', tipo_acao: 'consultar_agenda', dados: { data: '2026-11-11' } }));
  assert.ok(validarProposta({ id: 'proposta-7', tipo_acao: 'criar_turma', dados: { horario: '09:00', dias_semana: ['Segunda', 'Quarta'] } }));
  assert.ok(validarProposta({ id: 'proposta-8', tipo_acao: 'atualizar_turma', dados: { turma_id: 3, capacidade: 6 } }));
  assert.ok(validarProposta({ id: 'proposta-9', tipo_acao: 'remover_turma', dados: { turma_id: 3 } }));
  assert.ok(validarProposta({ id: 'proposta-10', tipo_acao: 'consultar_financeiro', dados: { subtipo: 'resumo' } }));
  assert.ok(validarProposta({ id: 'proposta-11', tipo_acao: 'vincular_plano', dados: { aluno_id: 10, plano_id: 2 } }));
  assert.ok(validarProposta({ id: 'proposta-12', tipo_acao: 'registrar_pagamento', dados: { aluno_id: 10, mensalidade_id: 50, meio: 'PIX' } }));
  assert.ok(validarProposta({ id: 'proposta-13', tipo_acao: 'gerar_relatorio', dados: { tipo_relatorio: 'geral', periodo: 'mes_atual' } }));
  assert.ok(validarProposta({ id: 'proposta-14', tipo_acao: 'matricular_alunos', dados: { matriculas: [{ aluno_nome: 'Ana', turma_nome: '09h' }] } }));
  assert.ok(validarProposta({ id: 'proposta-15', tipo_acao: 'executar_lote', dados: { alunos_cadastrar: [{ nome: 'João' }], matriculas: [{ aluno_nome: 'João', horario_inicio: '09:00' }] } }));
  assert.equal(contarItensLote({ alunos_cadastrar: [{ nome: 'A' }, { nome: 'B' }], turmas_criar: [{ nome: 'T1' }] }), 3);
  assert.ok(!validarProposta({ id: 'proposta-invalida', tipo_acao: 'acao_desconhecida', dados: {} }));
  assert.ok(!validarProposta({ id: 'proposta-1', alunos: [{ nome: { comando: 'executar' } }] }));
  assert.ok(!validarProposta({ alunos: [ana] }));
});

test('confirmação respeita os limites e formato do contrato do backend', () => {
  assert.equal(validarAlunos([{ ...ana, nome: 'a'.repeat(200) }]), '');
  assert.ok(validarAlunos([{ ...ana, nome: 'a'.repeat(201) }]));
  assert.ok(validarAlunos([{ ...ana, nome: 'Ana\nSilva' }]));
  assert.equal(validarAlunos([{ ...ana, telefone: '+55 (11) 99999-1111' }]), '');
  assert.equal(validarAlunos([{ ...ana, telefone: '1' + '.'.repeat(22) + '2345678' }]), '');
  assert.ok(validarAlunos([{ ...ana, telefone: '1' + '.'.repeat(23) + '2345678' }]));
  assert.ok(validarAlunos([{ ...ana, telefone: '11+999991111' }]));
  assert.ok(validarAlunos([{ ...ana, telefone: '11\t999991111' }]));
});

test('roteamento híbrido de áudio usa Web Speech para fala curta e Whisper para áudio longo ou fallback', () => {
  assert.equal(formatarDuracaoAudio(0), '0:00');
  assert.equal(formatarDuracaoAudio(5), '0:05');
  assert.equal(formatarDuracaoAudio(65), '1:05');
  assert.equal(escolherRotaAudio({ duracaoSegundos: 4, suportaWebSpeech: true, transcricaoNativa: 'Buscar aluno João' }), 'web_speech');
  assert.equal(escolherRotaAudio({ duracaoSegundos: 12, suportaWebSpeech: true, transcricaoNativa: 'Áudio longo detalhado' }), 'whisper');
  assert.equal(escolherRotaAudio({ duracaoSegundos: 3, suportaWebSpeech: false, transcricaoNativa: '' }), 'whisper');
  assert.equal(escolherRotaAudio({ duracaoSegundos: 3, suportaWebSpeech: true, transcricaoNativa: '' }), 'whisper');
});

test('detecção de silêncio finaliza o áudio apenas quando o silêncio passa de 5 segundos', () => {
  const inicio = 100_000;
  assert.equal(deveFinalizarPorSilencio(inicio, inicio + 4900), false);
  assert.equal(deveFinalizarPorSilencio(inicio, inicio + 5000), false);
  assert.equal(deveFinalizarPorSilencio(inicio, inicio + 5001), true);
});

test('memória de sessões retém conversas das últimas 24 horas e descarta expiradas', () => {
  const agora = 1_700_000_000_000;
  const sessoes = [
    { id: 'recente-1', atualizadoEm: agora - 10_000, mensagens: [{ id: '1', autor: 'usuario', texto: 'Gerar relatório de alunos' }] },
    { id: 'recente-2', atualizadoEm: agora - (TTL_SESSAO_24H_MS - 5000), mensagens: [], proposta: { id: 'p1', explicacao: 'Proposta pendente' } },
    { id: 'expirada', atualizadoEm: agora - (TTL_SESSAO_24H_MS + 1000), mensagens: [{ id: '2', autor: 'usuario', texto: 'Conversa antiga' }] },
    { id: 'vazia', atualizadoEm: agora - 1000, mensagens: [] },
  ];
  const filtradas = filtrarSessoes24h(sessoes, agora);
  assert.deepEqual(filtradas.map(s => s.id), ['recente-1', 'recente-2']);
  assert.equal(gerarTituloSessao(sessoes[0].mensagens), 'Gerar relatório de alunos');
});

// ---- envio otimista ----
function tela() {
  const estado = { mensagens: [{ id: 'a', autor: 'consultor', texto: 'Olá' }], rascunho: 'Quantos alunos?', limpezas: 0, pedidos: [] };
  const comum = {
    atualizar: (fn) => { estado.mensagens = fn(estado.mensagens); },
    limparCompositor: () => { estado.rascunho = ''; estado.limpezas += 1; },
    cancelado: () => false,
  };
  const bolha = { id: 'u1', autor: 'usuario', texto: 'Quantos alunos?' };
  return { estado, comum, bolha };
}

test('envio otimista: a mensagem aparece e o campo limpa antes de a API responder', async () => {
  const { estado, comum, bolha } = tela();
  let responder;
  const envio = enviarOtimista({
    ...comum, bolha, texto: bolha.texto, foto: null, mensagens: estado.mensagens,
    chamarApi: (pedido) => { estado.pedidos.push(pedido); return new Promise((r) => { responder = r; }); },
  });
  assert.deepEqual(estado.mensagens.at(-1), { ...bolha, pendente: true });
  assert.equal(estado.rascunho, '');
  assert.deepEqual(estado.pedidos[0].historico.map((m) => m.id), ['a']);
  estado.rascunho = 'próxima pergunta';
  responder({ mensagem: '4 alunos' });
  assert.deepEqual(await envio, { resposta: { mensagem: '4 alunos' } });
  assert.deepEqual(estado.mensagens.at(-1), bolha);
  assert.equal(estado.rascunho, 'próxima pergunta');
});

test('falha mantém uma só bolha e a nova tentativa reenvia texto e foto sem duplicar', async () => {
  const { estado, comum, bolha } = tela();
  const foto = { nome: 'lista.png', dados: 'data:x' };
  const falhou = await enviarOtimista({
    ...comum, bolha, texto: bolha.texto, foto, mensagens: estado.mensagens,
    chamarApi: async () => { throw new Error('429'); },
  });
  assert.equal(falhou.erro.message, '429');
  assert.equal(estado.mensagens.at(-1).falhou, true);
  assert.equal(estado.mensagens.at(-1).pendente, undefined);
  assert.deepEqual(mensagensEnviadas(estado.mensagens).map((m) => m.id), ['a']);

  const resultado = await enviarOtimista({
    ...comum, novaTentativa: falhou.falha, mensagens: estado.mensagens,
    chamarApi: async (pedido) => { estado.pedidos.push(pedido); return { mensagem: 'ok' }; },
  });
  assert.equal(resultado.resposta.mensagem, 'ok');
  assert.deepEqual([estado.pedidos[0].mensagem, estado.pedidos[0].foto], [bolha.texto, foto]);
  assert.deepEqual(estado.pedidos[0].historico.map((m) => m.id), ['a']);
  assert.deepEqual(estado.mensagens, [{ id: 'a', autor: 'consultor', texto: 'Olá' }, bolha]);
  assert.equal(estado.limpezas, 1, 'a nova tentativa não apaga o que a pessoa está digitando');
});

test('envio cancelado não mexe na conversa nova; sessão reaberta não fica pensando', async () => {
  const { estado, comum, bolha } = tela();
  let cancelado = false;
  const envio = enviarOtimista({
    ...comum, bolha, texto: bolha.texto, foto: null, mensagens: estado.mensagens, cancelado: () => cancelado,
    chamarApi: async () => { estado.mensagens = []; cancelado = true; throw new Error('abort'); },
  });
  assert.deepEqual(await envio, { cancelado: true });
  assert.deepEqual(estado.mensagens, []);
  assert.deepEqual(restaurarPendentes([{ ...bolha, pendente: true }]), [{ ...bolha, falhou: true }]);
});

// ---- texto rico das respostas ----
const texto = (valor) => ({ tipo: 'texto', texto: valor });

test('resposta rica: títulos, negrito, código e parágrafos com quebra de linha', () => {
  const blocos = formatarRespostaIA('## Resumo\n\nTotal: **4 alunos** em `09:00`.\nSegunda linha.\n\nOutro parágrafo');
  assert.deepEqual(blocos.map((b) => b.tipo), ['titulo', 'paragrafo', 'paragrafo']);
  assert.deepEqual(blocos[0].trechos, [texto('Resumo')]);
  assert.deepEqual(blocos[1].linhas[0], [texto('Total: '), { tipo: 'negrito', filhos: [texto('4 alunos')] }, texto(' em '), { tipo: 'codigo', texto: '09:00' }, texto('.')]);
  assert.equal(blocos[1].linhas.length, 2);
});

test('resposta rica: listas com marcadores, numeradas e subitens', () => {
  const [marcadores, numerada] = formatarRespostaIA('- Ana\n* **Bia**\n  - sub\n\n3. Três\n4. Quatro');
  assert.deepEqual([marcadores.tipo, marcadores.ordenada, marcadores.itens.length, marcadores.itens[2].sub], ['lista', false, 3, true]);
  assert.deepEqual([numerada.ordenada, numerada.inicio, numerada.itens.length], [true, 3, 2]);
  assert.equal(textoSimples('### Alunos\n1. **Ana**\n2. Bia'), 'Alunos\n\n1. Ana\n2. Bia');
});

test('resposta rica: HTML literal continua texto e ** sem par não aparece', () => {
  const [bloco] = formatarRespostaIA('<script>alert(1)</script> **sobrou');
  assert.deepEqual(bloco.linhas[0], [texto('<script>alert(1)</script> sobrou')]);
  assert.deepEqual(formatarRespostaIA('2 * 3 * 4')[0].linhas[0], [texto('2 * 3 * 4')]);
  const modal = readFileSync(new URL('../src/components/ConsultorIA/ConsultorModal.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(modal, /dangerouslySetInnerHTML|innerHTML/);
});
