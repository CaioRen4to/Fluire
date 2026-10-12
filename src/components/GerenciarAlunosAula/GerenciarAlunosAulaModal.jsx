import { useCallback, useState } from 'react';
import useInitialLoad from '../../hooks/useInitialLoad';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import { BotaoOutline } from '../BotaoPrimario/BotaoPrimario';
import { EstadoCarregando, EstadoErro } from '../EstadoVisual/EstadoVisual';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as alunosService from '../../services/alunosService';
import { extrairErro } from '../../services/api';
import { formatarDataAula } from '../../utils/dataAula.js';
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

/**
 * Matrícula de alunos em UMA aula persistida (aula_id real do backend).
 * Só é exibida quando aberta e com uma aula válida selecionada.
 */
export default function GerenciarAlunosAulaModal({
  aula,
  aberto = true,
  onFechar,
  onAlterado,
  onAtualizado,
  capacidadeMaxima = CAPACIDADE_MAXIMA_AULA,
}) {
  const aulaId = idAulaValido(aula?.id);
  const [matriculas, setMatriculas] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [operando, setOperando] = useState(null);
  const [aviso, setAviso] = useState(null);

  const notificarAtualizacao = () => {
    onAlterado?.();
    onAtualizado?.();
  };

  const carregar = useCallback(async (isCurrent = () => true) => {
    if (!aberto || !aula) return;
    if (!aulaId) {
      setErro('Esta aula não possui um identificador válido no servidor.');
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
      setErro(mensagemDe(e, 'Não foi possível carregar os alunos desta aula.'));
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
  const capacidade = resumoCapacidade(idsMatriculados.length, capacidadeMaxima);
  const disponiveis = alunosDisponiveisParaMatricula(alunos, idsMatriculados, busca);
  const alunosPorId = new Map(alunos.map((aluno) => [String(aluno.id), aluno]));

  const atualizarLista = async () => {
    const lista = await aulaAlunoService.obterAlunosDeUmaAula(aulaId);
    setMatriculas(Array.isArray(lista) ? lista : []);
    return lista;
  };

  const adicionar = async (aluno) => {
    if (operando) return;
    setOperando(String(aluno.id));
    setAviso(null);
    let gravado = false;
    try {
      const atual = await atualizarLista();
      const validacao = validarMatricula({
        alunoId: aluno.id,
        matriculados: (Array.isArray(atual) ? atual : []).map(idAlunoDaMatricula).filter(Boolean),
        capacidade: capacidadeMaxima,
      });
      if (!validacao.permitido) {
        setAviso({ tipo: 'erro', texto: validacao.motivo });
        return;
      }
      await aulaAlunoService.associar(aulaId, Number(aluno.id));
      gravado = true;
      notificarAtualizacao();
      await atualizarLista();
      setAviso({ tipo: 'sucesso', texto: `${aluno.nome} foi matriculado(a) nesta aula.` });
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

  const remover = async (registro) => {
    const alunoId = idAlunoDaMatricula(registro);
    if (operando || !alunoId) return;
    const nome = registro.nome || `Aluno #${alunoId}`;
    const confirmado = window.confirm(
      `Remover ${nome} desta aula?\n\nO aluno continuará cadastrado no sistema. Apenas a matrícula nesta aula será desfeita.`,
    );
    if (!confirmado) return;
    setOperando(alunoId);
    setAviso(null);
    let removido = false;
    try {
      await aulaAlunoService.remover(aulaId, Number(alunoId));
      removido = true;
      notificarAtualizacao();
      await atualizarLista();
      setAviso({ tipo: 'sucesso', texto: `${nome} foi removido(a) desta aula.` });
    } catch (e) {
      setAviso(
        removido
          ? { tipo: 'erro', texto: 'A remoção foi salva, mas não foi possível atualizar a lista. Reabra esta janela.' }
          : { tipo: 'erro', texto: mensagemDe(e, 'Não foi possível remover o aluno da aula.') },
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

  return (
    <ModalFormulario
      titulo="Alunos da aula"
      aberto={Boolean(aberto && aula)}
      ocupado={Boolean(operando)}
      onFechar={onFechar}
      rodape={<BotaoOutline texto="Concluir" icone="check" disabled={Boolean(operando)} onClick={onFechar} />}
    >
      <div className="matricula">
        <div className="matricula__resumo">
          <div>
            <strong>{aula?.nome || 'Aula'}</strong>
            <span>{formatarDataAula(aula)}{inicio && fim ? ` · ${inicio}–${fim}` : ''}</span>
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
                <p className="matricula__vazio">Nenhum aluno matriculado nesta aula ainda.</p>
              ) : (
                <ul className="matricula__lista">
                  {matriculas.map((reg) => {
                    const alunoId = idAlunoDaMatricula(reg);
                    const alunoOriginal = alunoId ? alunosPorId.get(alunoId) : null;
                    const nome = reg.nome || alunoOriginal?.nome || (alunoId ? `Aluno #${alunoId}` : 'Aluno');
                    const estaOperando = operando === alunoId;
                    return (
                      <li key={reg.id || alunoId} className="matricula__item">
                        <span className="matricula__item-nome">{nome}</span>
                        <button
                          type="button"
                          className="matricula__btn-remover"
                          disabled={Boolean(operando)}
                          onClick={() => remover(reg)}
                          aria-label={`Remover ${nome} da aula`}
                        >
                          <span aria-hidden="true" className="material-icons-outlined">
                            {estaOperando ? 'hourglass_empty' : 'person_remove'}
                          </span>
                          <span>{estaOperando ? 'Removendo...' : 'Remover'}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="matricula__secao" aria-labelledby="matricula-disponiveis">
              <div className="matricula__secao-topo">
                <h3 id="matricula-disponiveis">Disponíveis para matricular</h3>
                {capacidade.lotada && (
                  <span className="matricula__aviso-lotada">Aula com capacidade máxima atingida ({capacidadeMaxima})</span>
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
                      : 'Todos os alunos ativos já estão matriculados nesta aula.'}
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
                          title={capacidade.lotada ? `Capacidade máxima atingida (${capacidadeMaxima} alunos)` : 'Matricular aluno'}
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
