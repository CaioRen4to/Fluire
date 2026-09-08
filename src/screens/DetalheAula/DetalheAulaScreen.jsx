import { useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import useInitialLoad from '../../hooks/useInitialLoad';
import AppLayout from '../../components/AppLayout/AppLayout';
import { EstadoCarregando, EstadoErro } from '../../components/EstadoVisual/EstadoVisual';
import BotaoPrimario, { BotaoTexto, BotaoOutline } from '../../components/BotaoPrimario/BotaoPrimario';
import ModalFormulario from '../../components/ModalFormulario/ModalFormulario';
import InputPadrao from '../../components/InputPadrao/InputPadrao';
import * as aulasService from '../../services/aulasService';
import * as aulaAlunoService from '../../services/aulaAlunoService';
import * as alunosService from '../../services/alunosService';
import * as usuariosService from '../../services/usuariosService';
import './DetalheAulaScreen.css';
import '../Aulas/AulasScreen.css';

const DIAS = [
  { dia: 'Seg', nome: 'segunda-feira' }, { dia: 'Ter', nome: 'terça-feira' },
  { dia: 'Qua', nome: 'quarta-feira' }, { dia: 'Qui', nome: 'quinta-feira' },
  { dia: 'Sex', nome: 'sexta-feira' }, { dia: 'Sáb', nome: 'sábado' },
  { dia: 'Dom', nome: 'domingo' },
];

export default function DetalheAulaScreen() {
  const { id } = useParams();
  const idNumerico = parseInt(id, 10);
  const navigate = useNavigate();
  const [aula, setAula] = useState(null);
  const [alunosDaAula, setAlunosDaAula] = useState([]);
  const [alunos, setAlunos] = useState([]);
  const [alunosSelecionados, setAlunosSelecionados] = useState([]);
  const [estado, setEstado] = useState('carregando');
  const [erro, setErro] = useState(null);

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ nome: '', horarioInicio: '', horarioFim: '', diaSemana: 'segunda-feira', frequencia: 'Semanal', usuarioId: '' });
  const [professores, setProfessores] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erroFormulario, setErroFormulario] = useState('');

  const carregar = useCallback(async (isCurrent = () => true) => {
    try {
      let data = null;
      if (isNaN(idNumerico)) throw new Error('Identificador de aula inválido.');
      try {
        // Chamada direta ao endpoint GET /aulas/:id do backend
        data = await aulasService.buscarPorId(idNumerico);
        if (!isCurrent()) return;
      } catch (err) {
        // Fallback defensivo: se falhar (ex: 405 do servidor não reiniciado), busca todas e filtra
        console.warn('Falha na busca direta da aula. Usando fallback por listagem:', err);
        const todasAulas = await aulasService.listar();
        if (!isCurrent()) return;
        data = todasAulas.find((a) => parseInt(a?.id, 10) === idNumerico);
      }

      // Tratamento de Array defensivo: extrai a primeira posição se por algum motivo vier envelopado
      if (Array.isArray(data)) {
        data = data[0];
      }

      if (!data) {
        setEstado('erro');
        setErro('Aula não encontrada.');
        return;
      }

      // Busca os usuários/professores para resolver o nome
      let users = [];
      try {
        users = await usuariosService.listar().catch(() => []);
        if (!isCurrent()) return;
        setProfessores(users);
      } catch (err) {
        console.error('Falha ao buscar professores:', err);
      }

      const prof = users.find((u) => u.id?.toString() === data.usuarioId?.toString());
      data.professorNome = prof ? prof.nome : 'Professor não atribuído';

      setAula(data);

      try {
        const al = await aulaAlunoService.obterAlunosDeUmaAula(idNumerico);
        if (!isCurrent()) return;
        setAlunosDaAula(Array.isArray(al) ? al : []);
        setAlunosSelecionados(Array.isArray(al) ? al.map((a) => (a.aluno_id || a.id).toString()) : []);
      } catch (err) {
        console.error('Falha silenciosa ao buscar alunos da aula:', err);
      }

      try {
        const todosAlunos = await alunosService.listar();
        if (!isCurrent()) return;
        setAlunos(Array.isArray(todosAlunos) ? todosAlunos : []);
      } catch (err) {
        console.error('Falha silenciosa ao buscar alunos gerais:', err);
      }

      if (isCurrent()) setEstado('sucesso');
    } catch (e) {
      if (!isCurrent()) return;
      setErro(e.message || 'Erro ao processar requisição dos detalhes da aula');
      setEstado('erro');
    }
  }, [idNumerico]);

  const recarregar = () => { setEstado('carregando'); carregar(); };
  useInitialLoad(carregar);

  const handleExcluir = async () => {
    if (salvando || isNaN(idNumerico)) return;
    if (!window.confirm('Tem certeza que deseja excluir esta aula?')) return;
    setSalvando(true);
    setErroFormulario('');
    try {
      await aulasService.remover(idNumerico);
      navigate('/aulas', { replace: true });
    } catch (err) {
      console.error('Erro ao excluir aula:', err);
      setErroFormulario(err.message || 'Não foi possível excluir a aula.');
    } finally { setSalvando(false); }
  };

  const openEdit = () => {
    if (!aula) return;
    setForm({
      nome: aula.nome || '',
      horarioInicio: aula.horarioInicio || '',
      horarioFim: aula.horarioFim || '',
      diaSemana: aula.diaSemana || 'segunda-feira',
      frequencia: aula.frequencia || 'Semanal',
      usuarioId: aula.usuarioId?.toString() || ''
    });
    setAlunosSelecionados(alunosDaAula.map((a) => (a.aluno_id || a.id).toString()));
    setEditOpen(true);
  };

  const handleEditar = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroFormulario('');
    setSalvando(true);
    try {
      const aulaData = {
        ...form,
        usuarioId: form.usuarioId || '',
        id: idNumerico
      };
      
      // 1. PUT request para atualizar dados da aula
      await aulasService.atualizar(aulaData);

      // 2. Sincronização de alunos
      const existentes = await aulaAlunoService.obterAlunosDeUmaAula(idNumerico);
      const idsExistentes = new Set(existentes.map((x) => (x.aluno_id || x.id)?.toString()).filter(Boolean));
      const novos = new Set(alunosSelecionados);

      // Remove associações antigas que foram desmarcadas
      for (const idExist of idsExistentes) {
        if (!novos.has(idExist)) {
          await aulaAlunoService.remover(idNumerico, parseInt(idExist, 10));
        }
      }

      // Adiciona novas associações marcadas
      for (const idNovo of novos) {
        if (!idsExistentes.has(idNovo)) {
          await aulaAlunoService.associar(idNumerico, parseInt(idNovo, 10));
        }
      }

      setEditOpen(false);
      await carregar();
    } catch (err) {
      console.error('Erro ao editar aula:', err);
      setErroFormulario(err.message || 'Não foi possível atualizar os dados da aula.');
    } finally {
      setSalvando(false);
    }
  };

  const toggleAluno = (aId) => {
    setAlunosSelecionados((prev) =>
      prev.includes(aId) ? prev.filter((x) => x !== aId) : [...prev, aId]
    );
  };

  if (estado === 'carregando') {
    return (
      <AppLayout titulo="Detalhes da Aula">
        <EstadoCarregando />
      </AppLayout>
    );
  }

  // Proteção contra aula nula/indefinida
  if (estado === 'erro' || !aula) {
    return (
      <AppLayout titulo="Detalhes da Aula">
        <EstadoErro mensagem={erro || 'Nenhuma informação da aula pôde ser exibida.'} onTentarNovamente={recarregar} />
      </AppLayout>
    );
  }

  return (
    <AppLayout titulo="Detalhes da Aula">
      <div className="detalhe-aula__container fade-slide-up">
        <div className="detalhe-aula__card">
          <div className="detalhe-aula__icon">
            <span aria-hidden="true" className="material-icons">event_note</span>
          </div>
          <h2>{aula?.nome}</h2>
          <span className="detalhe-aula__sub">{aula?.diaSemana}</span>
        </div>
        <div className="detalhe-aula__info">
          <h3>Informações</h3>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">schedule</span>
            <div>
              <small>Horário</small>
              <span>{aula?.horarioInicio} - {aula?.horarioFim}</span>
            </div>
          </div>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">repeat</span>
            <div>
              <small>Frequência</small>
              <span>{aula?.frequencia}</span>
            </div>
          </div>
          <div className="detalhe-aula__row">
            <span aria-hidden="true" className="material-icons-outlined">person</span>
            <div>
              <small>Professor</small>
              <span>{aula?.professorNome || `Professor #${aula?.usuarioId}`}</span>
            </div>
          </div>
        </div>
        {alunosDaAula.length > 0 && (
          <div className="detalhe-aula__info">
            <h3>Alunos ({alunosDaAula.length})</h3>
            {alunosDaAula.map((a, i) => (
              <div
                key={i}
                className="detalhe-aula__row"
                onClick={() => navigate(`/alunos/${a.id || a.aluno_id}`)}
                style={{ cursor: 'pointer' }}
              >
                <span aria-hidden="true" className="material-icons-outlined">person</span>
                <div>
                  <span>{a.nome || `Aluno #${a.aluno_id || a.id}`}</span>
                </div>
              </div>
            ))}
          </div>
        )}
        <div className="detalhe-aula__actions">
          <BotaoPrimario
            texto="Frequência"
            icone="fact_check"
            onClick={() => navigate(`/frequencia/${idNumerico}`)}
          />
          <BotaoOutline
            disabled={salvando}
            texto="Editar"
            icone="edit"
            onClick={openEdit}
          />
          {!editOpen && erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <BotaoTexto disabled={salvando} texto="Excluir aula" cor="erro" onClick={handleExcluir} />
        </div>
      </div>

      <ModalFormulario
        titulo="Editar Aula"
        aberto={editOpen}
        ocupado={salvando}
        onFechar={() => setEditOpen(false)}
        rodape={<BotaoPrimario texto="Salvar" tipo="submit" form="form-editar-aula" carregando={salvando} />}
      >
        <form id="form-editar-aula" onSubmit={handleEditar} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-md)' }}>
          <fieldset disabled={salvando} className="form-fields">
          {erroFormulario && <p className="form-error" role="alert">{erroFormulario}</p>}
          <InputPadrao
            label="Nome da aula"
            value={form.nome}
            onChange={(e) => setForm({ ...form, nome: e.target.value })}
            icone="event_note"
          />
          <InputPadrao
            label="Horário início"
            hint="08:00"
            value={form.horarioInicio}
            onChange={(e) => setForm({ ...form, horarioInicio: e.target.value })}
            icone="schedule"
          />
          <InputPadrao
            label="Horário fim"
            hint="09:00"
            value={form.horarioFim}
            onChange={(e) => setForm({ ...form, horarioFim: e.target.value })}
            icone="schedule"
          />

          {/* Dia da semana — pills visuais */}
          <div className="input-padrao">
            <label className="input-padrao__label">Dia da semana</label>
            <div className="aulas-dias-pills">
              {DIAS.map((d) => (
                <button
                  key={d.nome}
                  type="button"
                  className={`aulas-dia-pill ${form.diaSemana === d.nome ? 'aulas-dia-pill--sel' : ''}`}
                  onClick={() => setForm({ ...form, diaSemana: d.nome })}
                >
                  {d.dia}
                </button>
              ))}
            </div>
          </div>

          {/* Professor */}
          <div className="input-padrao">
            <label className="input-padrao__label">Professor Responsável</label>
            <div className="select-wrapper">
              <span aria-hidden="true" className="material-icons select-wrapper__icon">person</span>
              <select
                className="select-wrapper__select"
                value={form.usuarioId}
                onChange={(e) => setForm({ ...form, usuarioId: e.target.value })}
              >
                <option value="">Selecione um professor...</option>
                {professores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
            </div>
          </div>

          <InputPadrao
            label="Frequência"
            value={form.frequencia}
            onChange={(e) => setForm({ ...form, frequencia: e.target.value })}
            icone="repeat"
          />

          {/* Alunos — chips toggle estilizados */}
          {alunos.length > 0 && (
            <div className="input-padrao">
              <label className="input-padrao__label">
                Alunos
                {alunosSelecionados.length > 0 && (
                  <span className="aulas-alunos-badge">{alunosSelecionados.length} selecionado{alunosSelecionados.length > 1 ? 's' : ''}</span>
                )}
              </label>
              <div className="aulas-alunos-chips">
                {alunos.map((a) => {
                  const sel = alunosSelecionados.includes(a.id?.toString());
                  return (
                    <button
                      key={a.id}
                      type="button"
                      className={`aulas-aluno-chip ${sel ? 'aulas-aluno-chip--sel' : ''}`}
                      onClick={() => toggleAluno(a.id?.toString())}
                    >
                      <span className="aulas-aluno-chip__avatar">{(a.nome || '?')[0].toUpperCase()}</span>
                      <span className="aulas-aluno-chip__nome">{a.nome}</span>
                      {sel && <span aria-hidden="true" className="material-icons aulas-aluno-chip__check">check</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          </fieldset>
        </form>
      </ModalFormulario>
    </AppLayout>
  );
}

