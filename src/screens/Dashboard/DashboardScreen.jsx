import { useState, useCallback, useEffect } from 'react';
import { Link } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import { useAuth } from '../../hooks/useAuth';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoErro } from '../../components/EstadoVisual/EstadoVisual';
import Esqueleto from '../../components/Esqueleto/Esqueleto';
import NumeroAnimado from '../../components/NumeroAnimado/NumeroAnimado';
import { buscarPainelDiario } from '../../services/dashboardDiarioService';
import { relogioDoEstudio, montarAgenda, frequenciaDaSemana, vencidasDoMes } from '../../utils/dashboardDiario.js';
import { formatarDataAula } from '../../utils/dataAula.js';
import { valorEmCentavos } from '../../utils/situacaoFinanceira.js';
import './DashboardScreen.css';

const moeda = (valor) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valorEmCentavos(valor) / 100);
const STATUS = { agendada: 'Agendada', andamento: 'Em andamento', encerrada: 'Encerrada', 'sem-horario': 'Horário a definir' };
function Icone({ children }) { return <span aria-hidden="true" className="material-icons-outlined">{children}</span>; }
const contado = (valor, formatar) => (valor == null ? '—' : <NumeroAnimado valor={valor} formatar={formatar} />);
const centavosEmMoeda = (centavos) => moeda(centavos / 100);

function DashboardProfessor({ usuario, dados, relogio, atualizado, recarregar, expandido, setExpandido, dataTexto, saudacao }) {
  const agenda = montarAgenda(dados, relogio.hoje, relogio.hora);
  const semana = frequenciaDaSemana(dados.frequencias, dados.alunos, relogio.hoje);
  const turmasAtivas = Array.isArray(dados.aulas)
    ? dados.aulas.filter((aula) => aula.ativo !== false)
    : null;
  const previstos = agenda && dados.vinculos ? new Set(agenda.flatMap((aula) => aula.alunoIds)).size : null;
  const pendentes = agenda && dados.vinculos && dados.frequencias ? agenda.filter((aula) => aula.chamadaPendente).length : null;
  const destaque = agenda?.find((aula) => aula.status === 'andamento') || agenda?.find((aula) => aula.status === 'agendada');
  const visiveis = expandido ? agenda : agenda?.slice(0, 4);

  return (
    <AppLayout titulo="Inicial">
      <div className="diario">
        <header className="diario-boas-vindas">
          <div>
            <p className="diario-data">{dataTexto}</p>
            <h2>{saudacao}{usuario?.nome ? ', ' + usuario.nome.trim().split(' ')[0] : ''}.</h2>
          </div>
          <button type="button" className="diario-atualizar" onClick={recarregar} aria-label="Atualizar tela inicial">
            <Icone>refresh</Icone>
            <span>Atualizar<small>Consultado às {atualizado}</small></span>
          </button>
        </header>

        <div className="diario-resumo" aria-label="Resumo de hoje">
          <div><Icone>event_note</Icone><strong>{contado(agenda?.length)}</strong><span>Aulas hoje</span></div>
          <div><Icone>groups</Icone><strong>{contado(previstos)}</strong><span>Alunos previstos</span></div>
          <div><Icone>fact_check</Icone><strong>{contado(pendentes)}</strong><span>Chamadas pendentes</span></div>
        </div>

        <div className="diario-colunas">
          <section className="diario-painel diario-agenda" aria-labelledby="diario-agenda-prof-titulo">
            <header className="diario-titulo">
              <div>
                <span className="diario-sobretitulo">Sua rotina</span>
                <h2 id="diario-agenda-prof-titulo">Agenda de hoje</h2>
              </div>
            </header>
            {destaque && (
              <Link to={'/aulas/' + destaque.id} className="diario-proxima">
                <Icone>{destaque.status === 'andamento' ? 'play_circle' : 'schedule'}</Icone>
                <div>
                  <small>{destaque.status === 'andamento' ? 'Acontecendo agora' : 'Próxima aula'} · {destaque.inicio}</small>
                  <strong>{destaque.nome}</strong>
                </div>
                <Icone>chevron_right</Icone>
              </Link>
            )}
            {!agenda ? (
              <p className="diario-vazio" role="status">Não foi possível consultar a agenda. Tente atualizar.</p>
            ) : agenda.length === 0 ? (
              <div className="diario-vazio">
                <Icone>event_available</Icone>
                <h3>Hoje está livre na agenda</h3>
                <p>Consulte as próximas aulas ou organize uma nova turma.</p>
                <Link to="/aulas">Abrir agenda <Icone>arrow_forward</Icone></Link>
              </div>
            ) : (
              <>
                <ol className="diario-aulas">
                  {visiveis.map((aula) => (
                    <li key={aula.id}>
                      <div className="diario-horario"><strong>{aula.inicio || '—'}</strong><small>{aula.fim || 'A definir'}</small></div>
                      <div className="diario-aula">
                        <Link to={'/aulas/' + aula.id} className="diario-aula-nome">{aula.nome}</Link>
                        <p>{aula.professor} · {aula.alunoIds ? aula.alunoIds.length + ' alunos' : 'Alunos indisponíveis'}</p>
                        <div className="diario-aula-rodape">
                          <span className={'diario-status diario-status--' + aula.status}>{STATUS[aula.status]}</span>
                          {aula.pendentes == null ? (
                            <small>Chamada indisponível</small>
                          ) : aula.alunoIds.length > 0 && (
                            <Link to={'/frequencia/' + aula.id} aria-label={'Abrir chamada de ' + aula.nome} className={aula.chamadaPendente ? 'diario-chamada--pendente' : ''}>
                              {aula.chamadaPendente ? 'Fazer chamada · ' + aula.pendentes : aula.pendentes === 0 ? 'Chamada registrada' : 'Abrir chamada'}
                              <Icone>chevron_right</Icone>
                            </Link>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
                {agenda.length > 4 && (
                  <button type="button" className="diario-expandir" onClick={() => setExpandido(!expandido)} aria-expanded={expandido}>
                    {expandido ? 'Mostrar menos' : 'Ver todas as ' + agenda.length + ' aulas de hoje'}
                    <Icone>{expandido ? 'expand_less' : 'expand_more'}</Icone>
                  </button>
                )}
                <p className="diario-nota">Chamadas pendentes: aulas que já começaram e têm alunos sem registro.</p>
              </>
            )}
          </section>

          <div className="diario-lateral">
            <section className="diario-painel" aria-labelledby="diario-frequencia-prof-titulo">
              <header className="diario-titulo">
                <div>
                  <span className="diario-sobretitulo">De segunda até hoje</span>
                  <h2 id="diario-frequencia-prof-titulo">Frequência da semana</h2>
                </div>
                <Icone>people_outline</Icone>
              </header>
              {!semana ? (
                <p className="diario-indisponivel" role="status">Frequência indisponível. Tente atualizar.</p>
              ) : semana.total === 0 ? (
                <p className="diario-indisponivel">Ainda não há chamadas registradas nesta semana.</p>
              ) : (
                <>
                  <div className="diario-presenca">
                    <strong>{contado(semana.percentual, (n) => `${n}%`)}</strong>
                    <span>de presença nas chamadas registradas<small>{semana.presencas} presenças · {semana.faltas} faltas</small></span>
                  </div>
                  <div className="diario-progresso" role="progressbar" aria-label="Presença na semana" aria-valuemin={0} aria-valuemax={100} aria-valuenow={semana.percentual}>
                    <span style={{ width: semana.percentual + '%' }} />
                  </div>
                  {semana.atencao == null ? (
                    <p className="diario-nota">Não foi possível consultar os alunos.</p>
                  ) : semana.atencao.length > 0 ? (
                    <div className="diario-acompanhar">
                      <h3>Vale acompanhar</h3>
                      <p>Até 50% de presença, com ao menos duas chamadas na semana.</p>
                      {semana.atencao.slice(0, 3).map((aluno) => (
                        <Link key={aluno.id} to={'/alunos/' + aluno.id}>
                          <strong>{aluno.nome}</strong>
                          <span>{aluno.faltas} faltas / {aluno.total} aulas<Icone>chevron_right</Icone></span>
                        </Link>
                      ))}
                      {semana.atencao.length > 3 && <p>Mais {semana.atencao.length - 3} alunos com frequência baixa.</p>}
                    </div>
                  ) : (
                    <p className="diario-nota">Nenhum aluno com frequência baixa nas chamadas desta semana.</p>
                  )}
                </>
              )}
              <Link className="diario-link-acao" to="/alunos">Consultar alunos<Icone>arrow_forward</Icone></Link>
            </section>

            <section className="diario-painel" aria-labelledby="diario-turmas-prof-titulo">
              <header className="diario-titulo">
                <div>
                  <span className="diario-sobretitulo">Programação</span>
                  <h2 id="diario-turmas-prof-titulo">Turmas cadastradas</h2>
                </div>
                <Icone>event_note</Icone>
              </header>
              {!turmasAtivas ? (
                <p className="diario-indisponivel" role="status">Turmas indisponíveis. Tente atualizar.</p>
              ) : turmasAtivas.length === 0 ? (
                <p className="diario-indisponivel">Nenhuma turma ativa cadastrada no momento.</p>
              ) : (
                <div className="diario-acompanhar">
                  {turmasAtivas.slice(0, 5).map((turma) => (
                    <Link key={turma.id} to={'/aulas/' + turma.id}>
                      <strong>{turma.nome}</strong>
                      <span>
                        {(turma.frequencia || formatarDataAula(turma))}{turma.horarioInicio ? ` · ${turma.horarioInicio}` : ''}
                        <Icone>chevron_right</Icone>
                      </span>
                    </Link>
                  ))}
                  {turmasAtivas.length > 5 && <p>Mais {turmasAtivas.length - 5} turmas ativas.</p>}
                </div>
              )}
              <Link className="diario-link-acao" to="/aulas">Gerenciar aulas e turmas<Icone>arrow_forward</Icone></Link>
            </section>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

export default function DashboardScreen() {
  const { usuario } = useAuth();
  const perfilAtual = String(usuario?.perfil || '').toLowerCase();
  const podeVerFinanceiro = perfilAtual === 'admin' || perfilAtual === 'dev';
  const [dados, setDados] = useState(null);
  const [relogio, setRelogio] = useState(relogioDoEstudio);
  const [tentativa, setTentativa] = useState(0);
  const [atualizado, setAtualizado] = useState('');
  const [expandido, setExpandido] = useState(false);
  const [erro, setErro] = useState(false);
  const carregar = useCallback(async (isCurrent) => {
    try {
      const resultado = await buscarPainelDiario(relogio.hoje, { incluirFinanceiro: podeVerFinanceiro });
      if (!isCurrent()) return;
      setDados({ ...resultado, tentativa });
      setAtualizado(relogioDoEstudio().hora);
      setErro(false);
    } catch {
      if (isCurrent()) setErro(true);
    }
  }, [relogio.hoje, tentativa, podeVerFinanceiro]);
  useInitialLoad(carregar);
  useEffect(() => {
    const atualizarRelogio = () => setRelogio(relogioDoEstudio());
    const timer = window.setInterval(atualizarRelogio, 60000);
    window.addEventListener('focus', atualizarRelogio);
    return () => { window.clearInterval(timer); window.removeEventListener('focus', atualizarRelogio); };
  }, []);
  const recarregar = () => { setErro(false); setTentativa((valor) => valor + 1); };

  if (erro) return <AppLayout titulo="Inicial"><EstadoErro mensagem="Não foi possível atualizar o painel." onTentarNovamente={recarregar} /></AppLayout>;
  if (!dados || dados.tentativa !== tentativa || dados.referencia !== relogio.hoje) return <AppLayout titulo="Inicial"><Esqueleto tipo="painel" mensagem="Preparando o seu dia..." /></AppLayout>;
  if (!dados.aulas && !dados.financeiro && !dados.alunos && !dados.frequencias) return <AppLayout titulo="Inicial"><EstadoErro mensagem="Os dados do estúdio estão indisponíveis agora." onTentarNovamente={recarregar} /></AppLayout>;

  const dataTexto = new Date(relogio.hoje + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' });
  const mesTexto = new Date(relogio.hoje + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const saudacao = relogio.hora < '12:00' ? 'Bom dia' : relogio.hora < '18:00' ? 'Boa tarde' : 'Boa noite';

  if (!podeVerFinanceiro) {
    return (
      <DashboardProfessor
        usuario={usuario}
        dados={dados}
        relogio={relogio}
        atualizado={atualizado}
        recarregar={recarregar}
        expandido={expandido}
        setExpandido={setExpandido}
        dataTexto={dataTexto}
        saudacao={saudacao}
      />
    );
  }

  const agenda = montarAgenda(dados, relogio.hoje, relogio.hora);
  const semana = frequenciaDaSemana(dados.frequencias, dados.alunos, relogio.hoje);
  const vencidas = vencidasDoMes(dados.mensalidades, relogio.hoje);
  const previstos = agenda && dados.vinculos ? new Set(agenda.flatMap((aula) => aula.alunoIds)).size : null;
  const pendentes = agenda && dados.vinculos && dados.frequencias ? agenda.filter((aula) => aula.chamadaPendente).length : null;
  const destaque = agenda?.find((aula) => aula.status === 'andamento') || agenda?.find((aula) => aula.status === 'agendada');
  const visiveis = expandido ? agenda : agenda?.slice(0, 4);
  const financeiro = dados.financeiro;

  return <AppLayout titulo="Inicial">
    <div className="diario">
      <header className="diario-boas-vindas">
        <div><p className="diario-data">{dataTexto}</p><h2>{saudacao}{usuario?.nome ? ', ' + usuario.nome.trim().split(' ')[0] : ''}.</h2><p>O seu estúdio, hoje.</p></div>
        <button type="button" className="diario-atualizar" onClick={recarregar} aria-label="Atualizar tela inicial"><Icone>refresh</Icone><span>Atualizar<small>Consultado às {atualizado}</small></span></button>
      </header>

      <div className="diario-resumo" aria-label="Resumo de hoje">
        <div><Icone>event_note</Icone><strong>{contado(agenda?.length)}</strong><span>Aulas hoje</span></div>
        <div><Icone>groups</Icone><strong>{contado(previstos)}</strong><span>Alunos previstos</span></div>
        <div><Icone>fact_check</Icone><strong>{contado(pendentes)}</strong><span>Chamadas pendentes</span></div>
      </div>

      <div className="diario-colunas">
        <section className="diario-painel diario-agenda" aria-labelledby="diario-agenda-titulo">
          <header className="diario-titulo"><div><span className="diario-sobretitulo">Sua rotina</span><h2 id="diario-agenda-titulo">Agenda de hoje</h2></div></header>
          {destaque && <Link to={'/aulas/' + destaque.id} className="diario-proxima"><Icone>{destaque.status === 'andamento' ? 'play_circle' : 'schedule'}</Icone><div><small>{destaque.status === 'andamento' ? 'Acontecendo agora' : 'Próxima aula'} · {destaque.inicio}</small><strong>{destaque.nome}</strong></div><Icone>chevron_right</Icone></Link>}
          {!agenda ? <p className="diario-vazio" role="status">Não foi possível consultar a agenda. Tente atualizar.</p> : agenda.length === 0 ? <div className="diario-vazio"><Icone>event_available</Icone><h3>Hoje está livre na agenda</h3><p>Consulte as próximas aulas ou organize uma nova turma.</p><Link to="/aulas">Abrir agenda <Icone>arrow_forward</Icone></Link></div> : <>
            <ol className="diario-aulas">{visiveis.map((aula) => <li key={aula.id}>
              <div className="diario-horario"><strong>{aula.inicio || '—'}</strong><small>{aula.fim || 'A definir'}</small></div>
              <div className="diario-aula"><Link to={'/aulas/' + aula.id} className="diario-aula-nome">{aula.nome}</Link><p>{aula.professor} · {aula.alunoIds ? aula.alunoIds.length + ' alunos' : 'Alunos indisponíveis'}</p>
                <div className="diario-aula-rodape"><span className={'diario-status diario-status--' + aula.status}>{STATUS[aula.status]}</span>
                  {aula.pendentes == null ? <small>Chamada indisponível</small> : aula.alunoIds.length > 0 && <Link to={'/frequencia/' + aula.id} aria-label={'Abrir chamada de ' + aula.nome} className={aula.chamadaPendente ? 'diario-chamada--pendente' : ''}>{aula.chamadaPendente ? 'Fazer chamada · ' + aula.pendentes : aula.pendentes === 0 ? 'Chamada registrada' : 'Abrir chamada'}<Icone>chevron_right</Icone></Link>}
                </div>
              </div>
            </li>)}</ol>
            {agenda.length > 4 && <button type="button" className="diario-expandir" onClick={() => setExpandido(!expandido)} aria-expanded={expandido}>{expandido ? 'Mostrar menos' : 'Ver todas as ' + agenda.length + ' aulas de hoje'}<Icone>{expandido ? 'expand_less' : 'expand_more'}</Icone></button>}
            <p className="diario-nota">Chamadas pendentes: aulas que já começaram e têm alunos sem registro.</p>
          </>}
        </section>

        <div className="diario-lateral">
          <section className="diario-painel diario-financeiro" aria-labelledby="diario-financeiro-titulo">
            <header className="diario-titulo"><div><span className="diario-sobretitulo">{mesTexto}</span><h2 id="diario-financeiro-titulo">Financeiro do mês</h2></div><Icone>account_balance_wallet</Icone></header>
            {financeiro ? <><div className="diario-saldo"><span>Saldo realizado no mês</span><strong className={valorEmCentavos(financeiro.saldo_realizado) < 0 ? 'diario-negativo' : ''}>{contado(valorEmCentavos(financeiro.saldo_realizado), centavosEmMoeda)}</strong></div><dl className="diario-fluxo"><div><dt>Entradas recebidas</dt><dd>{contado(valorEmCentavos(financeiro.entradas_realizadas), centavosEmMoeda)}</dd></div><div><dt>Saídas pagas</dt><dd>{contado(valorEmCentavos(financeiro.saidas_realizadas), centavosEmMoeda)}</dd></div></dl></> : <p className="diario-indisponivel" role="status">Resumo financeiro indisponível. Tente atualizar.</p>}
            {vencidas ? <div className={'diario-cobranca' + (vencidas.alunos ? ' diario-cobranca--atencao' : '')}><Icone>{vencidas.alunos ? 'receipt_long' : 'check_circle'}</Icone><div><strong>{vencidas.alunos ? vencidas.alunos + (vencidas.alunos === 1 ? ' aluno com mensalidade vencida' : ' alunos com mensalidades vencidas') : 'Nenhuma mensalidade vencida'}</strong><span>{vencidas.alunos ? moeda(vencidas.saldo / 100) + ' em atraso · competência deste mês' : 'Entre as mensalidades deste mês'}</span></div></div> : <p className="diario-indisponivel">Não foi possível consultar as mensalidades.</p>}
            <Link className="diario-link-acao" to="/financeiro">Consultar financeiro<Icone>arrow_forward</Icone></Link>
          </section>

          <section className="diario-painel" aria-labelledby="diario-frequencia-titulo">
            <header className="diario-titulo"><div><span className="diario-sobretitulo">De segunda até hoje</span><h2 id="diario-frequencia-titulo">Frequência da semana</h2></div><Icone>people_outline</Icone></header>
            {!semana ? <p className="diario-indisponivel" role="status">Frequência indisponível. Tente atualizar.</p> : semana.total === 0 ? <p className="diario-indisponivel">Ainda não há chamadas registradas nesta semana.</p> : <>
              <div className="diario-presenca"><strong>{contado(semana.percentual, (n) => `${n}%`)}</strong><span>de presença nas chamadas registradas<small>{semana.presencas} presenças · {semana.faltas} faltas</small></span></div>
              <div className="diario-progresso" role="progressbar" aria-label="Presença na semana" aria-valuemin={0} aria-valuemax={100} aria-valuenow={semana.percentual}><span style={{ width: semana.percentual + '%' }} /></div>
              {semana.atencao == null ? <p className="diario-nota">Não foi possível consultar os alunos.</p> : semana.atencao.length > 0 ? <div className="diario-acompanhar"><h3>Vale acompanhar</h3><p>Até 50% de presença, com ao menos duas chamadas na semana.</p>{semana.atencao.slice(0, 3).map((aluno) => <Link key={aluno.id} to={'/alunos/' + aluno.id}><strong>{aluno.nome}</strong><span>{aluno.faltas} faltas / {aluno.total} aulas<Icone>chevron_right</Icone></span></Link>)}{semana.atencao.length > 3 && <p>Mais {semana.atencao.length - 3} alunos com frequência baixa.</p>}</div> : <p className="diario-nota">Nenhum aluno com frequência baixa nas chamadas desta semana.</p>}
            </>}
            <Link className="diario-link-acao" to="/alunos">Consultar alunos<Icone>arrow_forward</Icone></Link>
          </section>
        </div>
      </div>
    </div>
  </AppLayout>;
}
