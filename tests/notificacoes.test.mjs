import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  abaPermitida, carregarAvisos, montarAbas, montarNotificacoes, rodapeDaAba, secoesDaAba, chaveDasVistas, chavesDosAvisos, contarNaoVistas, gravarVistas, lerVistas, marcarVistas, podarVistas,
} from '../src/utils/notificacoes.js';

const HOJE = '2026-12-01';
const ler = (caminho) => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8');

function servicosEspiados(falhar = []) {
  const chamadas = [];
  const criar = (nome, resposta) => async (...args) => {
    chamadas.push([nome, ...args]);
    if (falhar.includes(nome)) throw new Error('falha');
    return resposta;
  };
  return {
    chamadas,
    servicos: {
      listarAgenda: criar('agenda', { turmas: [{ id: '5', nome: 'Pilates', horarioInicio: '18:00', horarioFim: '19:00' }] }),
      listarMensalidades: criar('mensalidades', { mensalidades: [] }),
      listarAlertasPlanos: criar('alertas', { alertas: [] }),
    },
  };
}

test('RBAC fail-closed: professor, perfil ausente ou inválido não consultam nada do financeiro', async () => {
  for (const usuario of [{ perfil: 'professor' }, { perfil: null }, { perfil: 'root' }, {}, null, undefined]) {
    const { servicos, chamadas } = servicosEspiados();
    const dados = await carregarAvisos(usuario, HOJE, servicos);
    assert.deepEqual(chamadas, [['agenda', HOJE]], JSON.stringify(usuario));
    assert.equal(dados.gestao, false);
  }
});

test('gestão (admin e dev) busca atrasados, alertas de 30 dias e a agenda do dia', async () => {
  for (const perfil of ['admin', 'dev']) {
    const { servicos, chamadas } = servicosEspiados();
    await carregarAvisos({ perfil }, HOJE, servicos);
    assert.deepEqual(chamadas, [
      ['agenda', HOJE],
      ['mensalidades', { inicio: '2026-12', meses: 1, incluirAtrasados: true }],
      ['alertas', 30],
    ]);
  }
});

test('falha de uma consulta não derruba as outras e é informada', async () => {
  const { servicos } = servicosEspiados(['alertas']);
  const dados = await carregarAvisos({ perfil: 'admin' }, HOJE, servicos);
  assert.deepEqual(dados.falhas, ['alertas']);
  assert.equal(dados.aulas.length, 1);
});

test('atrasos são somados por aluno; pago, sem saldo e a vencer ficam de fora; destinos diretos', () => {
  const m = (aluno, vencimento, saldo, status = 'vencido') => ({ aluno_id: aluno, aluno_nome: `Aluno ${aluno}`, vencimento, saldo, status_pagamento: status });
  const { grupos, total } = montarNotificacoes({
    gestao: true,
    mensalidades: [
      m(2, '2026-11-06', '150.00'), m(1, '2026-10-02', '100.10'), m(1, '2026-11-02', '100.20'),
      m(3, '2026-12-01', '150.00', 'pendente'), m(4, '2026-11-01', '0.00'), m(5, '2026-11-01', '150.00', 'pago'),
    ],
    alertas: [{ aluno_plano_id: 9, aluno_id: 7, aluno_nome: 'Aline', plano_nome: 'Mensal', fim_em: '2026-11-30', alerta: 'encerrado', dias_restantes: -1 }],
    aulas: [{ id: '5', nome: 'Pilates', horarioInicio: '18:00', horarioFim: '19:00' }],
  }, HOJE, '10:00');
  assert.deepEqual(grupos.map((g) => [g.id, g.itens.length]), [['atrasos', 2], ['planos', 1], ['aulas', 1]]);
  assert.equal(total, 4);
  const [primeiro] = grupos[0].itens;
  assert.equal(primeiro.titulo, 'Aluno 1');
  assert.match(primeiro.meta, /200,30/);
  assert.match(primeiro.detalhe, /2 mensalidades atrasadas · desde 02\/10\/2026/);
  assert.equal(primeiro.destino, '/financeiro?aba=mensalidades&alunoId=1');
  assert.equal(grupos[1].itens[0].destino, '/alunos/7');
  assert.equal(grupos[1].itens[0].meta, '30/11/2026');
  assert.equal(grupos[1].itens[0].detalhe, 'Mensal: encerrado');
  assert.equal(grupos[2].itens[0].meta, '18:00');
  assert.equal(grupos[2].itens[0].destino, `/aulas/5?data=${HOJE}`);
});

test('sem gestão, dados financeiros nunca viram aviso; aula encerrada sai e estado vazio é zero', () => {
  const dados = {
    gestao: false,
    mensalidades: [{ aluno_id: 1, saldo: '10.00', status_pagamento: 'vencido', vencimento: '2026-11-01' }],
    alertas: [{ aluno_plano_id: 1, aluno_id: 1 }],
    aulas: [
      { id: '1', nome: 'Cedo', horarioInicio: '07:00', horarioFim: '08:00' },
      { id: '2', nome: 'Agora', horarioInicio: '09:30', horarioFim: '10:30' },
    ],
  };
  const { grupos, total } = montarNotificacoes(dados, HOJE, '10:00');
  assert.deepEqual(grupos.map((g) => g.id), ['aulas']);
  assert.equal(total, 1);
  assert.match(grupos[0].itens[0].detalhe, /^Em andamento · até 10:30/);
  assert.deepEqual(montarNotificacoes({}, HOJE, '10:00'), { grupos: [], total: 0 });
});

test('alertas de planos só na aba Mensalidades; sino no cabeçalho e acessível', () => {
  const financeiro = ler('src/screens/Financeiro/FinanceiroScreen.jsx');
  assert.match(financeiro, /\{aba === 'mensalidades' && <AlertasPlanos /);
  assert.equal(financeiro.match(/<AlertasPlanos/g).length, 1);
  assert.match(ler('src/components/AppLayout/AppLayout.jsx'), /<NotificacoesSino \/>/);
  const sino = ler('src/components/NotificacoesSino/NotificacoesSino.jsx');
  for (const trecho of [/aria-haspopup="dialog"/, /aria-expanded=\{aberto\}/, /'Escape'/, /'pointerdown'/, /role="dialog"/]) {
    assert.match(sino, trecho);
  }
});

const grupo = (id, n) => ({ id, itens: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}` })) });
const GRUPOS = [grupo('atrasos', 8), grupo('planos', 29), grupo('aulas', 7)];

test('gestão tem Todas, Atrasos, Planos e Aulas com contadores, inclusive zerados', () => {
  const abas = montarAbas({ gestao: true, grupos: GRUPOS });
  assert.deepEqual(abas.map((a) => [a.rotulo, a.total]), [['Todas', 44], ['Atrasos', 8], ['Planos', 29], ['Aulas', 7]]);
  assert.deepEqual(montarAbas({ gestao: true }).map((a) => a.total), [0, 0, 0, 0]);
});

test('RBAC nas abas: sem gestão só existe Aulas, mesmo com grupos financeiros nos dados', () => {
  for (const gestao of [false, undefined, null, 'true', 1]) {
    const abas = montarAbas({ gestao, grupos: GRUPOS });
    assert.deepEqual(abas.map((a) => a.id), ['aulas'], String(gestao));
    for (const pedida of ['todas', 'atrasos', 'planos']) assert.equal(abaPermitida(abas, pedida), 'aulas');
    for (const pedida of ['todas', 'atrasos', 'planos', 'aulas']) {
      assert.ok(secoesDaAba(GRUPOS, abas, pedida).every((s) => s.id === 'aulas'));
      assert.deepEqual(rodapeDaAba(pedida, gestao, HOJE), { rotulo: 'Ver Agenda de hoje', destino: `/aulas?data=${HOJE}` });
    }
  }
});

test('Todas resume 3 por categoria; cada aba lista só a própria categoria inteira', () => {
  const abas = montarAbas({ gestao: true, grupos: GRUPOS });
  assert.deepEqual(secoesDaAba(GRUPOS, abas, 'todas').map((s) => [s.id, s.itens.length, s.total]), [['atrasos', 3, 8], ['planos', 3, 29], ['aulas', 3, 7]]);
  assert.deepEqual(secoesDaAba(GRUPOS, abas, 'planos').map((s) => [s.id, s.itens.length]), [['planos', 29]]);
  assert.deepEqual(secoesDaAba([], abas, 'atrasos'), []);
});

test('rodapé acompanha a aba e falha de consulta marca a categoria', () => {
  assert.deepEqual(rodapeDaAba('todas', true, HOJE), { rotulo: 'Ir para Financeiro', destino: '/financeiro' });
  for (const aba of ['atrasos', 'planos']) assert.deepEqual(rodapeDaAba(aba, true, HOJE), { rotulo: 'Abrir Mensalidades', destino: '/financeiro?aba=mensalidades' });
  assert.equal(rodapeDaAba('aulas', true, HOJE).rotulo, 'Ver Agenda de hoje');
  assert.deepEqual(montarAbas({ gestao: true, falhas: ['alertas'] }).map((a) => a.falhou), [true, false, true, false]);
});

test('painel: tablist acessível, atualizar, rodapé e chave de cache preservada, sem Comunicados/Fluire', () => {
  const sino = ler('src/components/NotificacoesSino/NotificacoesSino.jsx');
  for (const trecho of [/role="tablist"/, /role="tab"/, /aria-selected=\{selecionada\}/, /'tabpanel'/, /'ArrowRight'/, /aria-label="Atualizar notificações"/, /className="sino__rodape"/, /Tudo em dia por aqui/]) {
    assert.match(sino, trecho);
  }
  assert.ok(sino.includes('const chave = `${usuario?.id}|${usuario?.perfil}|${hoje}`;'));
  assert.doesNotMatch(sino, /Novidades|Publicar comunicado|notificacoesService/);
  assert.doesNotMatch(ler('src/navigation/AppNavigator.jsx'), /\/comunicados/);
  assert.doesNotMatch(ler('src/components/SideMenu/SideMenu.jsx'), /\/comunicados/);
});

test('vistas: contagem de não vistas, marcação sem duplicar e item novo reacende', () => {
  const grupos = [grupo('atraso', 2), grupo('aula', 1)];
  assert.equal(contarNaoVistas(grupos, []), 3);
  const uma = marcarVistas([], ['atraso-0']);
  assert.equal(contarNaoVistas(grupos, uma), 2);
  const todas = marcarVistas(uma, chavesDosAvisos(grupos));
  assert.deepEqual(todas, ['atraso-0', 'atraso-1', 'aula-0']);
  assert.equal(contarNaoVistas(grupos, todas), 0);
  assert.equal(contarNaoVistas([grupo('atraso', 3)], todas), 1);
});

test('vistas: poda o que saiu da lista, mas não apaga categoria cuja consulta falhou', () => {
  const vistas = ['atraso-1', 'plano-2', 'aula-3'];
  const grupos = [{ id: 'atrasos', itens: [{ id: 'atraso-1' }] }];
  assert.deepEqual(podarVistas(vistas, grupos), ['atraso-1']);
  assert.deepEqual(podarVistas(vistas, grupos, ['alertas']), ['atraso-1', 'plano-2']);
  assert.deepEqual(podarVistas(vistas, [], ['mensalidades', 'alertas', 'aulas']), vistas);
});

test('vistas: aula do dia seguinte é um aviso novo', () => {
  const aulas = [{ id: 5, horarioInicio: '08:00', nome: 'Turma' }];
  const chaves = (dia) => chavesDosAvisos(montarNotificacoes({ aulas }, dia, '07:00').grupos);
  assert.notDeepEqual(chaves('2026-12-02'), chaves('2026-12-03'));
});

test('vistas: chave por usuário e memória quando o storage falha', () => {
  assert.equal(chaveDasVistas(7), 'fluire_sino_vistas:7');
  const dados = new Map();
  const ok = { getItem: (k) => dados.get(k) ?? null, setItem: (k, v) => dados.set(k, v) };
  gravarVistas(ok, chaveDasVistas(7), ['atraso-1']);
  assert.deepEqual(lerVistas(ok, chaveDasVistas(7)), ['atraso-1']);
  assert.deepEqual(lerVistas(ok, chaveDasVistas(8)), []);
  dados.set(chaveDasVistas(8), '{quebrado');
  assert.deepEqual(lerVistas(ok, chaveDasVistas(8)), []);
  const cheio = { getItem: () => null, setItem() { throw new Error('quota'); } };
  gravarVistas(cheio, chaveDasVistas(9), ['aula-1']);
  assert.deepEqual(lerVistas(cheio, chaveDasVistas(9)), ['aula-1']);
  gravarVistas(null, chaveDasVistas(10), ['aula-2']);
  assert.deepEqual(lerVistas(null, chaveDasVistas(10)), ['aula-2']);
});

test('celular: aviso de atualização antes do cabeçalho e fixo só no desktop', () => {
  const layout = ler('src/components/AppLayout/AppLayout.jsx');
  assert.ok(layout.indexOf('<AtualizacaoBanner />') < layout.indexOf('<header'));
  const css = ler('src/components/NovidadesModal/AtualizacaoBanner.css');
  assert.doesNotMatch(css.slice(0, css.indexOf('@media (min-width: 900px)')), /position: fixed/);
});
