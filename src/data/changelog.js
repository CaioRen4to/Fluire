// Notas de versão. A versão atual vem do package.json; a cada release, adicione um objeto no topo.
// categoria: 'novidade' | 'melhoria' | 'correcao'. `perfis` (opcional) restringe o item; sem ele, todos veem.
const GESTAO = ['admin', 'dev'];

export const CHANGELOG = [
  {
    versao: '1.5.0',
    data: '2026-12-01',
    itens: [
      { categoria: 'novidade', titulo: 'Sino de notificações por categorias', descricao: 'Avisos do estúdio e aulas em um só painel, com abas e contadores, na identidade visual do Fluire.' },
      { categoria: 'novidade', titulo: 'Alertas de planos nas mensalidades', descricao: 'Planos vencendo ou vencidos aparecem na aba Mensalidades.', perfis: GESTAO },
      { categoria: 'novidade', titulo: 'Renovação e adiantamento de planos', descricao: 'Renove um plano ou adiante parcelas direto pelo aluno.', perfis: GESTAO },
      { categoria: 'novidade', titulo: 'Novidades e atualizações do app', descricao: 'Veja o que mudou em cada versão e atualize o Fluire sem sair da tela.' },
      { categoria: 'melhoria', titulo: 'Mensalidades em blocos', descricao: 'Mais espaçamento e leitura mais clara na lista de mensalidades.', perfis: GESTAO },
      { categoria: 'melhoria', titulo: 'Telas mais responsivas', descricao: 'Layouts ajustados para celular e computador.' },
      { categoria: 'melhoria', titulo: 'Consultor IA quita o valor integral', descricao: 'A FluirIA registra a quitação completa de uma mensalidade.', perfis: GESTAO },
      { categoria: 'melhoria', titulo: 'Início dos planos ajustado', descricao: 'A data de início do plano segue a regra do estúdio.', perfis: GESTAO },
      { categoria: 'melhoria', titulo: 'Parcelas atrasadas no Financeiro', descricao: 'O Financeiro destaca as parcelas em atraso.', perfis: GESTAO },
      { categoria: 'correcao', titulo: 'Proteção contra pagamento duplicado', descricao: 'Um clique repetido ou reenvio não registra o mesmo pagamento duas vezes.', perfis: GESTAO },
    ],
  },
  {
    versao: '1.4.0',
    data: '2026-11-26',
    itens: [
      { categoria: 'novidade', titulo: 'Planos no cadastro do aluno', descricao: 'Cadastre e edite o plano do aluno na mesma tela.', perfis: GESTAO },
      { categoria: 'novidade', titulo: 'Acesso por perfil', descricao: 'Telas e ações seguem o perfil de cada pessoa, com aviso quando o acesso é negado.' },
      { categoria: 'melhoria', titulo: 'Tela de Professores', descricao: 'A lista segue a hierarquia de perfis do estúdio.', perfis: GESTAO },
      { categoria: 'correcao', titulo: 'Mensagens de erro em português', descricao: 'Avisos que apareciam em inglês agora estão em português.' },
    ],
  },
];
