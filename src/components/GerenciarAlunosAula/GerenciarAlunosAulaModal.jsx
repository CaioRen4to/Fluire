import { useCallback, useState } from 'react';
import useInitialLoad from '../../hooks/useInitialLoad';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import { BotaoOutline } from '../BotaoPrimario/BotaoPrimario';
import { EstadoCarregando, EstadoErro } from '../EstadoVisual/EstadoVisual';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as alunosService from '../../services/alunosService';
import { extrairErro } from '../../services/api';
import {
  DIAS_SEMANA_OPCOES,
  dataAulaISO,
  diaSemanaIndice,
  formatarDataAula,
  formatarDiasSemana,
  formatarRecorrenciaTurma,
  normalizarDiasSemana,
} from '../../utils/dataAula.js';
import { hojeISO } from '../../utils/formatDate.js';
import { CAPACIDADE_MAXIMA_AULA } from '../../constants/agenda.js';
import {
  alunosDisponiveisParaMatricula,
  idAlunoDaMatricula,
  idAulaValido,
  normalizarHorario,
  resumoCapacidade,
  validarMatricula,
} from '../../utils/agendaAulas.js';
import './GerenciarAlunosAulaModal.css';

const mensagemDe = (erro, padrao) => (erro?.response ? extrairErro(erro, padrao) : erro?.message || padrao);

function diasPadraoDaTurma(aula, dataRef) {
  const diasTurma = normalizarDiasSemana(aula?.diasSemana ?? aula?.dias_semana);
  if (diasTurma.length > 0) return diasTurma;
  const idx = diaSemanaIndice(dataRef || dataAulaISO(aula) || hojeISO());
  return idx !== null ? [idx] : [0];
}

/**
 * Matrícula de alunos em UMA turma persistida (turma_id real do backend).
 * Suporta matrícula fixa por dias da semana (ex: Seg e Qui), reposição e aula avulsa.
 */
export default function GerenciarAlunosAulaModal({
  aula,
  dataReferencia = null,
  aberto = true,
  onFechar,
  onAlterado,
  onAtualizado,
  capacidadeMaxima = CAPACIDADE_MAXIMA_AULA,
  dataPadrao = '',
}) {
  const aulaId = idAulaValido(aula?.id);
  const capEfetiva = aula?.capacidadeMaxima || capacidadeMaxima;
  const dataBase = dataReferencia || dataPadrao || dataAulaISO(aula) || hojeISO();

  const [matriculas, setMatriculas] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [operando, setOperando] = useState(null);
  const [aviso, setAviso] = useState(null);

  // Configuração de recorrência da nova matrícula
  const [tipoMatricula, setTipoMatricula] = useState(() => {
    const t = (aula?.tipoRecorrencia || aula?.tipo_recorrencia || 'semanal').toLowerCase();
    return t === 'diaria' || t === 'mensal' ? t : 'semanal';
  });
  const [diasSemanaMatricula, setDiasSemanaMatricula] = useState(() => diasPadraoDaTurma(aula, dataBase));
  const [dataUnica, setDataUnica] = useState(dataBase);

  // Edição rápida de dias de um aluno já matriculado
  const [editandoMatriculaId, setEditandoMatriculaId] = useState(null);
  const [diasEdicao, setDiasEdicao] = useState([]);

  const notificarAtualizacao = () => {
    onAlterado?.();
    onAtualizado?.();
  };

  const carregar = useCallback(async (isCurrent = () => true) => {
    if (!aberto || !aula) return;
    if (!aulaId) {
      setErro('Esta turma não possui um identificador válido no servidor.');
      setEstado('erro');
      return;
    }
    setEstado('carregando');
    setErro('');
    setAviso(null);
    try {
      const [lista, todos] = await Promise.all([
        aulaAlunoService.obterAlunosDeUmaAula(aulaId),
        alunosService.listar(),
      ]);
      if (!isCurrent()) return;
      setMatriculas(Array.isArray(lista) ? lista : []);
      setAlunos(Array.isArray(todos) ? todos : []);
      setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(mensagemDe(e, 'Não foi possível carregar os alunos desta turma.'));
      setEstado('erro');
    }
  }, [aberto, aula, aulaId]);

  useInitialLoad(carregar);

  const recarregar = () => {
    if (aberto && aula && aulaId) {
      carregar();
    }
  };

  const idsMatriculados = matriculas.map(idAlunoDaMatricula).filter(Boolean);
  const totalOcupado = aula?.vagasOcupadas ?? idsMatriculados.length;
  const capacidade = resumoCapacidade(totalOcupado, capEfetiva);
  const disponiveis = alunosDisponiveisParaMatricula(alunos, idsMatriculados, busca);
  const alunosPorId = new Map(alunos.map((aluno) => [String(aluno.id), aluno]));

  const toggleDiaNovaMatricula = (valorDia) => {
    setDiasSemanaMatricula((prev) => {
      if (prev.includes(valorDia)) {
        if (prev.length === 1) return prev; // mantém ao menos 1 dia
        return prev.filter((d) => d !== valorDia);
      }
      return [...prev, valorDia].sort((a, b) => a - b);
    });
  };

  const toggleDiaEdicao = (valorDia) => {
    setDiasEdicao((prev) => {
      if (prev.includes(valorDia)) {
        if (prev.length === 1) return prev;
        return prev.filter((d) => d !== valorDia);
      }
      return [...prev, valorDia].sort((a, b) => a - b);
    });
  };

  const atualizarLista = async () => {
    const lista = await aulaAlunoService.obterAlunosDeUmaAula(aulaId);
    setMatriculas(Array.isArray(lista) ? lista : []);
    return lista;
  };

  const adicionar = async (aluno) => {
    if (operando) return;
    if (tipoMatricula === 'semanal' && diasSemanaMatricula.length === 0) {
      setAviso({ tipo: 'erro', texto: 'Selecione pelo menos um dia da semana para a matrícula.' });
      return;
    }
    setOperando(String(aluno.id));
    setAviso(null);
    let gravado = false;
    try {
      const atual = await atualizarLista();
      const validacao = validarMatricula({
        alunoId: aluno.id,
        matriculados: (Array.isArray(atual) ? atual : []).map(idAlunoDaMatricula).filter(Boolean),
        capacidade: capEfetiva,
      });
      if (!validacao.permitido && tipoMatricula === 'semanal') {
        setAviso({ tipo: 'erro', texto: validacao.motivo });
        return;
      }

      const ehDataUnica = tipoMatricula === 'reposicao' || tipoMatricula === 'avulsa';
      await aulaAlunoService.associar(aulaId, Number(aluno.id), {
        tipoRecorrencia: tipoMatricula,
        diasSemana: tipoMatricula === 'semanal' ? diasSemanaMatricula : undefined,
        dataInicio: ehDataUnica ? dataUnica : (aula?.dataInicio || dataBase),
        dataFim: ehDataUnica ? dataUnica : undefined,
      });
      gravado = true;
      notificarAtualizacao();
      await atualizarLista();
      const detalheTipo = ehDataUnica
        ? `(${tipoMatricula === 'reposicao' ? 'Reposição' : 'Aula avulsa'} em ${dataUnica.split('-').reverse().join('/')})`
        : tipoMatricula === 'semanal'
          ? `(${formatarDiasSemana(diasSemanaMatricula)})`
          : '';
      setAviso({ tipo: 'sucesso', texto: `${aluno.nome} foi matriculado(a) nesta turma ${detalheTipo}.`.trim() });
    } catch (e) {
      setAviso(
        gravado
          ? { tipo: 'erro', texto: 'A matrícula foi salva, mas não foi possível atualizar a lista. Reabra esta janela.' }
          : { tipo: 'erro', texto: mensagemDe(e, 'Não foi possível matricular o aluno.') },
      );
    } finally {
      setOperando(null);
    }
  };

  const salvarEdicaoDias = async (reg) => {
    const matId = reg.matriculaId || reg.id;
    if (!matId || operando) return;
    setOperando(`edit-${matId}`);
    setAviso(null);
    try {
      await aulaAlunoService.atualizarMatricula(matId, {
        tipoRecorrencia: 'semanal',
        diasSemana: diasEdicao,
      });
      setEditandoMatriculaId(null);
      notificarAtualizacao();
      await atualizarLista();
      setAviso({ tipo: 'sucesso', texto: 'Dias de frequência do aluno atualizados com sucesso.' });
    } catch (e) {
      setAviso({ tipo: 'erro', texto: mensagemDe(e, 'Não foi possível atualizar os dias do aluno.') });
    } finally {
      setOperando(null);
    }
  };

  const remover = async (registro) => {
    const alunoId = idAlunoDaMatricula(registro);
    if (operando || !alunoId) return;
    const nome = registro.nome || registro.aluno_nome || `Aluno #${alunoId}`;
    const confirmado = window.confirm(
      `Remover ${nome} desta turma?\n\nO aluno continuará cadastrado no sistema. Apenas a matrícula nesta turma será desfeita.`,
    );
    if (!confirmado) return;
    setOperando(alunoId);
    setAviso(null);
    let removido = false;
    try {
      await aulaAlunoService.remover(aulaId, Number(alunoId), registro.matriculaId);
      removido = true;
      notificarAtualizacao();
      await atualizarLista();
      setAviso({ tipo: 'sucesso', texto: `${nome} foi removido(a) desta turma.` });
    } catch (e) {
      setAviso(
        removido
          ? { tipo: 'erro', texto: 'A remoção foi salva, mas não foi possível atualizar a lista. Reabra esta janela.' }
          : { tipo: 'erro', texto: mensagemDe(e, 'Não foi possível remover o aluno da turma.') },
      );
    } finally {
      setOperando(null);
    }
  };

  if (!aberto || !aula) {
    return null;
  }

  const inicio = normalizarHorario(aula?.horarioInicio);
  const fim = normalizarHorario(aula?.horarioFim);
  const diasDisponiveisTurma = normalizarDiasSemana(aula?.diasSemana ?? aula?.dias_semana);
  const opcoesDias = diasDisponiveisTurma.length > 0
    ? DIAS_SEMANA_OPCOES.filter((d) => diasDisponiveisTurma.includes(d.valor))
    : DIAS_SEMANA_OPCOES;

  return (
    <ModalFormulario
      titulo="Alunos da turma"
      aberto={Boolean(aberto && aula)}
      ocupado={Boolean(operando)}
      onFechar={onFechar}
      rodape={<BotaoOutline texto="Concluir" icone="check" disabled={Boolean(operando)} onClick={onFechar} />}
    >
      <div className="matricula">
        <div className="matricula__resumo">
          <div>
            <strong>{aula?.nome || 'Turma'}</strong>
            <span>
              {aula?.frequencia || formatarDataAula(aula)}
              {inicio && fim ? ` · ${inicio}–${fim}` : ''}
            </span>
          </div>
          {estado === 'sucesso' && (
            <span className={`matricula__ocupacao${capacidade.lotada ? ' matricula__ocupacao--lotada' : ''}`}>
              {capacidade.texto}
              <small>{capacidade.lotada ? 'Lotada' : `${capacidade.vagas} ${capacidade.vagas === 1 ? 'vaga' : 'vagas'}`}</small>
            </span>
          )}
        </div>

        {aviso && (
          <p className={`matricula__aviso matricula__aviso--${aviso.tipo}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>
            <span aria-hidden="true" className="material-icons-outlined">{aviso.tipo === 'erro' ? 'error_outline' : 'check_circle'}</span>
            {aviso.texto}
          </p>
        )}

        {estado === 'carregando' && <EstadoCarregando mensagem="Carregando alunos..." />}
        {estado === 'erro' && <EstadoErro mensagem={erro} onTentarNovamente={aulaId ? recarregar : undefined} />}

        {estado === 'sucesso' && (
          <>
            <section className="matricula__secao" aria-labelledby="matricula-matriculados">
              <h3 id="matricula-matriculados">Matriculados ({idsMatriculados.length})</h3>
              {matriculas.length === 0 ? (
                <p className="matricula__vazio">Nenhum aluno matriculado nesta turma ainda.</p>
              ) : (
                <ul className="matricula__lista">
                  {matriculas.map((reg) => {
                    const alunoId = idAlunoDaMatricula(reg);
                    const alunoOriginal = alunoId ? alunosPorId.get(alunoId) : null;
                    const nome = reg.nome || reg.aluno_nome || alunoOriginal?.nome || (alunoId ? `Aluno #${alunoId}` : 'Aluno');
                    const estaOperando = operando === alunoId;
                    const matKey = reg.matriculaId || reg.id || alunoId;
                    const estaEditandoDias = editandoMatriculaId === matKey;
                    const tipoRec = (reg.tipoRecorrencia || reg.tipo_recorrencia || 'semanal').toLowerCase();
                    const resumoRec = tipoRec === 'reposicao' || tipoRec === 'avulsa'
                      ? `${tipoRec === 'reposicao' ? 'Reposição' : 'Aula avulsa'}${reg.dataInicio ? ` · ${reg.dataInicio.split('-').reverse().join('/')}` : ''}`
                      : formatarRecorrenciaTurma(reg);

                    return (
                      <li key={matKey} className="matricula__item matricula__item--bloco">
                        <div className="matricula__item-linha">
                          <div className="matricula__item-info">
                            <span className="matricula__item-nome">{nome}</span>
                            <small className="matricula__item-sub">{resumoRec}</small>
                          </div>
                          <div className="matricula__item-acoes">
                            {tipoRec === 'semanal' && (reg.matriculaId || reg.id) && (
                              <button
                                type="button"
                                className="matricula__btn-secundario"
                                disabled={Boolean(operando)}
                                onClick={() => {
                                  if (estaEditandoDias) {
                                    setEditandoMatriculaId(null);
                                  } else {
                                    setEditandoMatriculaId(matKey);
                                    setDiasEdicao(
                                      reg.diasSemana?.length > 0
                                        ? reg.diasSemana
                                        : diasPadraoDaTurma(aula, dataBase)
                                    );
                                  }
                                }}
                                aria-expanded={estaEditandoDias}
                                aria-label={`Configurar dias da semana de ${nome}`}
                              >
                                <span aria-hidden="true" className="material-icons-outlined">date_range</span>
                                <span>Dias</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="matricula__btn-remover"
                              disabled={Boolean(operando)}
                              onClick={() => remover(reg)}
                              aria-label={`Remover ${nome} da turma`}
                            >
                              <span aria-hidden="true" className="material-icons-outlined">
                                {estaOperando ? 'hourglass_empty' : 'person_remove'}
                              </span>
                              <span>{estaOperando ? 'Removendo...' : 'Remover'}</span>
                            </button>
                          </div>
                        </div>

                        {estaEditandoDias && (
                          <div className="matricula__editor-dias" role="group" aria-label={`Dias da semana para ${nome}`}>
                            <div className="matricula__dias-chips">
                              {opcoesDias.map((d) => {
                                const ativo = diasEdicao.includes(d.valor);
                                return (
                                  <button
                                    key={d.valor}
                                    type="button"
                                    aria-pressed={ativo}
                                    className={`matricula__dia-chip ${ativo ? 'matricula__dia-chip--ativo' : ''}`}
                                    onClick={() => toggleDiaEdicao(d.valor)}
                                  >
                                    {d.sigla}
                                  </button>
                                );
                              })}
                            </div>
                            <button
                              type="button"
                              className="matricula__btn-adicionar"
                              disabled={Boolean(operando)}
                              onClick={() => salvarEdicaoDias(reg)}
                            >
                              Salvar dias
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="matricula__secao" aria-labelledby="matricula-disponiveis">
              <div className="matricula__secao-topo">
                <h3 id="matricula-disponiveis">Configurar nova matrícula</h3>
                {capacidade.lotada && (
                  <span className="matricula__aviso-lotada">Capacidade máxima atingida ({capEfetiva})</span>
                )}
              </div>

              {/* Seletor de modalidade de matrícula: Fixo Semanal, Reposição ou Avulsa */}
              <div className="matricula__config-box">
                <div className="matricula__modos" role="radiogroup" aria-label="Tipo de matrícula do aluno">
                  {[
                    { id: 'semanal', rotulo: 'Fixo Semanal' },
                    { id: 'reposicao', rotulo: 'Reposição' },
                    { id: 'avulsa', rotulo: 'Aula Avulsa' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="radio"
                      aria-checked={tipoMatricula === m.id}
                      className={`matricula__modo-btn ${tipoMatricula === m.id ? 'matricula__modo-btn--ativo' : ''}`}
                      onClick={() => setTipoMatricula(m.id)}
                    >
                      {m.rotulo}
                    </button>
                  ))}
                </div>

                {tipoMatricula === 'semanal' && (
                  <div className="matricula__dias-wrap">
                    <span className="matricula__dias-label">Dias em que o aluno frequenta esta turma:</span>
                    <div className="matricula__dias-chips" role="group" aria-label="Dias da semana da matrícula">
                      {opcoesDias.map((d) => {
                        const ativo = diasSemanaMatricula.includes(d.valor);
                        return (
                          <button
                            key={d.valor}
                            type="button"
                            aria-pressed={ativo}
                            className={`matricula__dia-chip ${ativo ? 'matricula__dia-chip--ativo' : ''}`}
                            onClick={() => toggleDiaNovaMatricula(d.valor)}
                          >
                            {d.sigla}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {(tipoMatricula === 'reposicao' || tipoMatricula === 'avulsa') && (
                  <div className="matricula__data-unica-wrap">
                    <label htmlFor="input-data-reposicao" className="matricula__dias-label">
                      Data da {tipoMatricula === 'reposicao' ? 'reposição' : 'aula avulsa'}:
                    </label>
                    <input
                      id="input-data-reposicao"
                      type="date"
                      className="matricula__input-data"
                      value={dataUnica}
                      onChange={(e) => setDataUnica(e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="matricula__busca">
                <span aria-hidden="true" className="material-icons-outlined">search</span>
                <input
                  type="search"
                  placeholder="Buscar aluno por nome, e-mail ou telefone..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  aria-label="Buscar alunos disponíveis"
                />
              </div>

              {disponiveis.length === 0 ? (
                <p className="matricula__vazio">
                  {busca.trim()
                    ? 'Nenhum aluno encontrado para a busca.'
                    : alunos.length === 0
                      ? 'Nenhum aluno cadastrado no estúdio.'
                      : 'Todos os alunos ativos já estão matriculados nesta turma.'}
                </p>
              ) : (
                <ul className="matricula__lista">
                  {disponiveis.map((aluno) => {
                    const estaOperando = operando === String(aluno.id);
                    const desabilitado = Boolean(operando) || capacidade.lotada;
                    return (
                      <li key={aluno.id} className="matricula__item">
                        <div className="matricula__item-info">
                          <span className="matricula__item-nome">{aluno.nome}</span>
                          {(aluno.email || aluno.telefone) && (
                            <small className="matricula__item-sub">{aluno.email || aluno.telefone}</small>
                          )}
                        </div>
                        <button
                          type="button"
                          className="matricula__btn-adicionar"
                          disabled={desabilitado}
                          onClick={() => adicionar(aluno)}
                          title={capacidade.lotada ? `Capacidade máxima atingida (${capEfetiva} alunos)` : 'Matricular aluno'}
                          aria-label={`Matricular ${aluno.nome}`}
                        >
                          <span aria-hidden="true" className="material-icons-outlined">
                            {estaOperando ? 'hourglass_empty' : 'person_add'}
                          </span>
                          <span>{estaOperando ? 'Adicionando...' : 'Matricular'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </ModalFormulario>
  );
}
