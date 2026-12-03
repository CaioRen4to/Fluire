import telaSobDemanda from './telaSobDemanda';

const DashboardScreen = telaSobDemanda(() => import('../screens/Dashboard/DashboardScreen'));
const AlunosScreen = telaSobDemanda(() => import('../screens/Alunos/AlunosScreen'));
const DetalheAlunoScreen = telaSobDemanda(() => import('../screens/DetalheAluno/DetalheAlunoScreen'));
const AulasScreen = telaSobDemanda(() => import('../screens/Aulas/AulasScreen'));
const DetalheAulaScreen = telaSobDemanda(() => import('../screens/DetalheAula/DetalheAulaScreen'));
const FrequenciaScreen = telaSobDemanda(() => import('../screens/Frequencia/FrequenciaScreen'));
const HistoricoScreen = telaSobDemanda(() => import('../screens/Historico/HistoricoScreen'));
const PerfilScreen = telaSobDemanda(() => import('../screens/Perfil/PerfilScreen'));
const ProfessoresScreen = telaSobDemanda(() => import('../screens/Professores/ProfessoresScreen'));
const FinanceiroScreen = telaSobDemanda(() => import('../screens/Financeiro/FinanceiroScreen'));
const CadastroScreen = telaSobDemanda(() => import('../screens/Cadastro/CadastroScreen'));

export const appRoutes = [
  { path: '/dashboard', Screen: DashboardScreen },
  { path: '/alunos', Screen: AlunosScreen },
  { path: '/alunos/:id', Screen: DetalheAlunoScreen },
  { path: '/aulas', Screen: AulasScreen },
  { path: '/aulas/:id', Screen: DetalheAulaScreen },
  { path: '/frequencia', Screen: FrequenciaScreen },
  { path: '/frequencia/:aulaId', Screen: FrequenciaScreen },
  { path: '/historico', Screen: HistoricoScreen, perfis: ['admin', 'dev'] },
  { path: '/perfil', Screen: PerfilScreen },
  { path: '/professores', Screen: ProfessoresScreen, perfis: ['admin', 'dev'] },
  { path: '/financeiro', Screen: FinanceiroScreen, perfis: ['admin', 'dev'] },
  { path: '/cadastro', Screen: CadastroScreen, perfis: ['dev'] },
];
