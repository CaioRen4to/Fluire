import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import logoFluire from '../../assets/images/logo-fluire.webp';
import BotaoPrimario, { BotaoTexto } from '../../components/BotaoPrimario/BotaoPrimario';
import ConfirmacaoSucesso from '../../components/ConfirmacaoSucesso/ConfirmacaoSucesso';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import api, { extrairErro } from '../../services/api';
import { dataLocal } from '../../utils/dataAula';
import { criarReagendamentoDemo } from './reagendamentoDemo';
import './ReagendamentoAlunoScreen.css';

function formatarData(iso, opcoes = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return dataLocal(iso)?.toLocaleDateString('pt-BR', opcoes) || '';
}

function Icone({ nome, className = '' }) {
  const desenho = {
    event_available: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 6 3 3 5-5" /></>,
    event_note: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-13 4h8m-8 4h5" /></>,
    schedule: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" /></>,
    info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6m0-10v.1" /></>,
    favorite_border: <path d="M12 20 4.5 13C-2 6 7 0 12 7c5-7 14-1 7.5 6Z" />,
    link: <><path d="m10 8 2-2a5 5 0 0 1 7 7l-2 2m-3 1-2 2a5 5 0 0 1-7-7l2-2m2 6 6-6" /></>,
    check_circle: <><circle cx="12" cy="12" r="9" /><path d="m7 12 3 3 7-7" /></>,
    chevron_left: <path d="m15 6-6 6 6 6" />,
    chevron_right: <path d="m9 6 6 6-6 6" />,
    arrow_downward: <path d="M12 4v16m-6-6 6 6 6-6" />,
    close: <path d="m6 6 12 12M6 18 18 6" />,
    touch_app: <><path d="M9 12V5a2 2 0 0 1 4 0v6l2-1 5 3-2 8H9l-5-6a2 2 0 0 1 3-2l2 2" /></>,
    event_busy: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-12 3 6 6m-6 0 6-6" /></>,
  }[nome];
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={`reagendamento-icone ${className}`}>{desenho}</svg>;
}

function ResumoAula({ aula, titulo, destaque = false }) {
  if (!aula) return null;
  return (
    <div className={`reagendamento-resumo ${destaque ? 'reagendamento-resumo--destaque' : ''}`}>
      <span className="reagendamento-resumo__rotulo">{titulo}</span>
      <strong className="reagendamento-resumo__data">{formatarData(aula.data)}</strong>
      <span className="reagendamento-resumo__horario"><Icone nome="schedule" />{aula.horarioInicio} às {aula.horarioFim}</span>
      <span className="reagendamento-resumo__detalhe">{aula.nome} · Prof. {aula.professorNome}</span>
    </div>
  );
}

export default function ReagendamentoAlunoScreen() {
  const { token } = useParams();
  const demonstracao = token === 'demo';
  const [dados, setDados] = useState(() => (demonstracao ? criarReagendamentoDemo() : null));
  const [carregando, setCarregando] = useState(() => Boolean(token && !demonstracao));
  const [erroLink, setErroLink] = useState('');
  const [dataSelecionada, setDataSelecionada] = useState(() => (demonstracao ? criarReagendamentoDemo().datas[0] : ''));
  const [semana, setSemana] = useState(0);
  const [aulaId, setAulaId] = useState(null);
  const [confirmacaoAberta, setConfirmacaoAberta] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroConfirmacao, setErroConfirmacao] = useState('');
  const [resultado, setResultado] = useState(null);
  const [aulaConfirmada, setAulaConfirmada] = useState(null);
  const resultadoRef = useRef(null);

  useEffect(() => {
    const tituloAnterior = document.title;
    document.title = 'Reagendar minha aula | Fluire';
    return () => { document.title = tituloAnterior; };
  }, []);

  useEffect(() => {
    let ativo = true;

    Promise.resolve().then(() => {
      if (!ativo) return null;

      if (!token) {
        setDados(null);
        setCarregando(false);
        setErroLink('');
        return null;
      }

      if (demonstracao) {
        const demo = criarReagendamentoDemo();
        setDados(demo);
        setDataSelecionada(demo.datas[0] || '');
        setSemana(0);
        setAulaId(null);
        setErroLink('');
        setCarregando(false);
        return null;
      }

      setCarregando(true);
      setErroLink('');

      return api.get(`/reagendamentos/${encodeURIComponent(token)}`)
        .then((response) => {
          if (!ativo) return;
          const payload = response.data || {};
          const datasApi = Array.isArray(payload.datas) ? payload.datas : [];
          const aulasApi = Array.isArray(payload.aulas)
            ? payload.aulas
            : (Array.isArray(payload.turmas_disponiveis) ? payload.turmas_disponiveis : []);

          setDados({
            aluno: payload.aluno || { nome: 'Aluno' },
            aulaAtual: payload.aulaAtual || payload.aula_atual,
            datas: datasApi,
            aulas: aulasApi,
          });
          setDataSelecionada(datasApi[0] || '');
          setSemana(0);
          setAulaId(null);
        })
        .catch((error) => {
          if (!ativo) return;
          setDados(null);
          setErroLink(
            extrairErro(
              error,
              'Não foi possível consultar sua aula por este link. Entre em contato com o estúdio para reagendar.'
            )
          );
        })
        .finally(() => {
          if (ativo) setCarregando(false);
        });
    });

    return () => {
      ativo = false;
    };
  }, [token, demonstracao]);

  useEffect(() => {
    if (resultadoRef.current) {
      resultadoRef.current.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [resultado]);

  const listaDatas = dados?.datas || [];
  const listaAulas = dados?.aulas || [];
  const datasVisiveis = listaDatas.slice(semana * 7, semana * 7 + 7);
  const aulasDoDia = listaAulas.filter(aula => aula.data === dataSelecionada);
  const aulasComVagas = aulasDoDia.filter(aula => aula.vagasDisponiveis > 0);
  const aulaSelecionada = listaAulas.find(aula => aula.id === aulaId && aula.data === dataSelecionada && aula.vagasDisponiveis > 0);
  const vagasNaData = (data) => listaAulas.filter(aula => aula.data === data && aula.vagasDisponiveis > 0).length;

  function selecionarData(data) {
    setDataSelecionada(data);
    setAulaId(null);
    setErroConfirmacao('');
  }

  function mudarSemana(proximaSemana) {
    setSemana(proximaSemana);
    selecionarData(listaDatas[proximaSemana * 7]);
  }

  async function confirmar() {
    if (!aulaSelecionada || resultado || enviando) return;

    if (demonstracao) {
      setAulaConfirmada(aulaSelecionada);
      setConfirmacaoAberta(false);
      setResultado('reagendado');
      return;
    }

    setEnviando(true);
    setErroConfirmacao('');

    try {
      const response = await api.post(`/reagendamentos/${encodeURIComponent(token)}/confirmar`, {
        turma_id: aulaSelecionada.turmaId ?? aulaSelecionada.turma_id,
        data: aulaSelecionada.data,
        aula_id: aulaSelecionada.id,
      });
      const confirmada = response.data?.novaAula || response.data?.nova_aula || aulaSelecionada;
      setAulaConfirmada(confirmada);
      setConfirmacaoAberta(false);
      setResultado('reagendado');
    } catch (error) {
      setErroConfirmacao(
        extrairErro(error, 'Não foi possível confirmar o reagendamento. Tente outro horário.')
      );
    } finally {
      setEnviando(false);
    }
  }

  function reiniciar() {
    setResultado(null);
    setAulaConfirmada(null);
    setAulaId(null);
    setErroConfirmacao('');
  }

  return (
    <div className="reagendamento">
      <div className="reagendamento__container page-enter">
        <header className="reagendamento__header">
          <img src={logoFluire} alt="Fluire Studio de Pilates" className="reagendamento__logo" />
          <span className="reagendamento__selo"><Icone nome="event_available" />Sua aula, no seu tempo</span>
        </header>

        {demonstracao && (
          <p className="reagendamento__demo" role="note">
            <Icone nome="info" />Demonstração da tela. As aulas e vagas são fictícias; nenhuma alteração será salva.
          </p>
        )}

        {carregando ? (
          <main className="reagendamento__estado reagendamento__painel">
            <div className="reagendamento__estado-icone"><Icone nome="schedule" /></div>
            <h1>Consultando sua aula...</h1>
            <p>Aguarde um instante enquanto carregamos os horários disponíveis.</p>
          </main>
        ) : (!dados || erroLink) ? (
          <main className="reagendamento__estado reagendamento__painel">
            <div className="reagendamento__estado-icone"><Icone nome="link" /></div>
            <h1>{token ? 'Reagendamento indisponível' : 'Use seu link de reagendamento'}</h1>
            <p>{token
              ? (erroLink || 'Não foi possível consultar sua aula por este link. Entre em contato com o estúdio para reagendar.')
              : 'Abra o link que você recebeu no WhatsApp para consultar sua aula e os horários disponíveis.'}</p>
            <p className="reagendamento__nota">Se quiser manter sua aula, não precisa fazer nada.</p>
          </main>
        ) : resultado ? (
          <main className="reagendamento__estado reagendamento__painel reagendamento__resultado">
            {resultado === 'reagendado' ? (
              // Só chega aqui depois da resposta de sucesso da API (ou na demonstração).
              <ConfirmacaoSucesso decorativo />
            ) : (
              <div className="reagendamento__estado-icone"><Icone nome="event_available" /></div>
            )}
            <h1 ref={resultadoRef} tabIndex={-1}>
              {resultado === 'reagendado'
                ? (demonstracao ? 'Reagendamento simulado!' : 'Reagendamento confirmado!')
                : 'Pode manter sua aula'}
            </h1>
            <p>{resultado === 'reagendado'
              ? `${dados.aluno.nome}, veja como ficará sua aula no novo horário.`
              : 'Para manter a data e o horário originais, basta não confirmar um reagendamento.'}</p>
            <ResumoAula
              aula={resultado === 'reagendado' ? (aulaConfirmada || aulaSelecionada) : dados.aulaAtual}
              titulo={resultado === 'reagendado' ? (demonstracao ? 'Nova aula · demonstração' : 'Sua nova aula') : 'Sua aula atual'}
              destaque
            />
            <p className="reagendamento__nota">
              {resultado === 'reagendado'
                ? (demonstracao
                  ? 'Esta é uma prévia. Sua aula real não foi alterada.'
                  : 'Seu novo horário já está reservado. Esperamos você no estúdio!')
                : 'Sua data e seu horário originais continuam confirmados.'}
            </p>
            {demonstracao && <BotaoTexto texto="Voltar à demonstração" onClick={reiniciar} />}
          </main>
        ) : (
          <>
            <div className="reagendamento__introducao">
              <span className="reagendamento__sobretitulo">REAGENDAMENTO DE AULA</span>
              <h1 ref={resultadoRef} tabIndex={-1}>Um novo horário para você</h1>
              <p>Olá, {dados.aluno.nome}! Escolha a data e o horário que combinam com a sua rotina.</p>
            </div>

            <main className="reagendamento__conteudo">
              <aside className="reagendamento__lateral" aria-label="Sua aula e orientações">
                <section className="reagendamento__painel reagendamento__aula-atual" aria-labelledby="aula-atual-titulo">
                  <div className="reagendamento__titulo-secao">
                    <span className="reagendamento__icone-secao"><Icone nome="event_note" /></span>
                    <h2 id="aula-atual-titulo">Sua aula atual</h2>
                  </div>
                  <ResumoAula aula={dados.aulaAtual} titulo="Agendada para" />
                  <p className="reagendamento__aviso"><Icone nome="info" />Sua aula só muda depois que você confirmar o novo horário.</p>
                </section>

                <div className="reagendamento__orientacao">
                  <Icone nome="favorite_border" />
                  <div><strong>Vai manter sua aula?</strong><p>Não precisa fazer nada. Sua data e seu horário continuam os mesmos.</p></div>
                </div>
                <BotaoTexto texto="Manter minha aula" onClick={() => setResultado('mantido')} />
              </aside>

              <section className="reagendamento__painel reagendamento__opcoes" aria-labelledby="escolher-data-titulo">
                <div className="reagendamento__titulo-secao">
                  <span className="reagendamento__passo">1</span>
                  <div><h2 id="escolher-data-titulo">Escolha uma data</h2><p>Consulte as vagas dos próximos {listaDatas.length || 7} dias.</p></div>
                </div>

                {datasVisiveis.length > 0 && (
                  <div className="reagendamento__periodo">
                    <span>{formatarData(datasVisiveis[0], { day: '2-digit', month: 'short' })} — {formatarData(datasVisiveis.at(-1), { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                    <div className="reagendamento__navegacao-datas">
                      <button type="button" aria-label="Datas anteriores" disabled={semana === 0} onClick={() => mudarSemana(semana - 1)}><Icone nome="chevron_left" /></button>
                      <button type="button" aria-label="Próximas datas" disabled={(semana + 1) * 7 >= listaDatas.length} onClick={() => mudarSemana(semana + 1)}><Icone nome="chevron_right" /></button>
                    </div>
                  </div>
                )}

                <div key={semana} className="reagendamento__datas" role="group" aria-label="Datas para reagendamento">
                  {datasVisiveis.map(data => (
                    <button
                      key={data}
                      type="button"
                      className={`reagendamento__dia ${dataSelecionada === data ? 'reagendamento__dia--selecionado' : ''}`}
                      aria-pressed={dataSelecionada === data}
                      aria-label={`${formatarData(data)}, ${vagasNaData(data) ? `${vagasNaData(data)} horários com vagas` : 'sem vagas'}`}
                      onClick={() => selecionarData(data)}
                    >
                      <span className="reagendamento__dia-semana">{formatarData(data, { weekday: 'short' }).replace('.', '')}</span>
                      <strong>{formatarData(data, { day: '2-digit' })}</strong>
                      <span className={`reagendamento__dia-indicador ${vagasNaData(data) ? 'reagendamento__dia-indicador--vagas' : ''}`} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <span className="reagendamento__legenda"><span aria-hidden="true" />Datas com vagas disponíveis</span>

                <div className="reagendamento__horarios" aria-live="polite">
                  <div className="reagendamento__titulo-secao">
                    <span className="reagendamento__passo">2</span>
                    <div><h2 id="escolher-horario-titulo">Escolha um horário</h2><p>{formatarData(dataSelecionada)}</p></div>
                  </div>

                  <div key={dataSelecionada} className="reagendamento__troca-dia">
                  {aulasComVagas.length === 0 ? (
                    <div className="reagendamento__sem-vagas">
                      <Icone nome="event_busy" />
                      <strong>Sem vagas nesta data</strong>
                      <p>Escolha outro dia para encontrar um horário disponível. Sua aula atual continua agendada.</p>
                    </div>
                  ) : (
                    <fieldset className="reagendamento__lista-aulas">
                      <legend className="reagendamento__sr-only">Horários de {formatarData(dataSelecionada)}</legend>
                      {aulasDoDia.map(aula => {
                        const lotada = aula.vagasDisponiveis === 0;
                        return (
                          <label key={aula.id} className={`reagendamento__aula ${aulaId === aula.id ? 'reagendamento__aula--selecionada' : ''} ${lotada ? 'reagendamento__aula--lotada' : ''}`}>
                            <input type="radio" name="nova-aula" value={aula.id} checked={aulaId === aula.id} disabled={lotada} onChange={() => setAulaId(aula.id)} />
                            <span className="reagendamento__aula-info">
                              <strong>{aula.horarioInicio} <span>às {aula.horarioFim}</span></strong>
                              <span>{aula.nome} · Prof. {aula.professorNome}</span>
                            </span>
                            <span className={`reagendamento__vagas ${lotada ? 'reagendamento__vagas--lotada' : ''}`}>
                              {lotada ? 'Lotado' : `${aula.vagasDisponiveis} ${aula.vagasDisponiveis === 1 ? 'vaga' : 'vagas'}`}
                            </span>
                          </label>
                        );
                      })}
                    </fieldset>
                  )}
                  </div>
                </div>
              </section>
            </main>

            <div className="reagendamento__confirmar reagendamento__painel">
              <div className="reagendamento__selecao" aria-live="polite">
                <Icone nome={aulaSelecionada ? 'event_available' : 'touch_app'} />
                <div><strong>{aulaSelecionada ? 'Novo horário selecionado' : 'Escolha seu novo horário'}</strong>
                  <p>{aulaSelecionada
                    ? `${formatarData(aulaSelecionada.data, { day: '2-digit', month: 'short' })} · ${aulaSelecionada.horarioInicio} às ${aulaSelecionada.horarioFim}`
                    : 'Selecione uma aula com vaga para continuar.'}</p>
                </div>
              </div>
              <BotaoPrimario texto="Revisar reagendamento" disabled={!aulaSelecionada} onClick={() => { setErroConfirmacao(''); setConfirmacaoAberta(true); }} />
            </div>

            <ModalFormulario
              titulo="Confirmar reagendamento?"
              aberto={confirmacaoAberta}
              onFechar={() => { if (!enviando) setConfirmacaoAberta(false); }}
              iconeFechar={<Icone nome="close" />}
              rodape={
                <div className="reagendamento__modal-acoes">
                  <BotaoPrimario texto={enviando ? 'Confirmando...' : 'Confirmar reagendamento'} disabled={enviando} onClick={confirmar} />
                  <BotaoTexto texto="Voltar e escolher outro horário" disabled={enviando} onClick={() => setConfirmacaoAberta(false)} />
                </div>
              }
            >
              <div className="reagendamento__revisao">
              <p className="reagendamento__modal-texto">Confira a troca antes de confirmar.</p>
              <ResumoAula aula={dados.aulaAtual} titulo="De · sua aula atual" />
              <div className="reagendamento__troca"><Icone nome="arrow_downward" /></div>
              {aulaSelecionada && <ResumoAula aula={aulaSelecionada} titulo="Para · sua nova aula" destaque />}
              </div>
              {erroConfirmacao && <p className="reagendamento__nota" role="alert">{erroConfirmacao}</p>}
              <p className="reagendamento__nota">
                {demonstracao
                  ? 'Nesta demonstração, a confirmação é simulada e não altera nenhuma aula real.'
                  : 'Ao confirmar, sua vaga será transferida para o novo dia e horário selecionados.'}
              </p>
            </ModalFormulario>
          </>
        )}

        <footer className="reagendamento__rodape">Fluire Studio de Pilates <span>Um tempo para cuidar de você.</span></footer>
      </div>
    </div>
  );
}
