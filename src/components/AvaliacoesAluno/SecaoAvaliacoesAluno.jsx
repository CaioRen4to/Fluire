import { useState, useEffect, useCallback } from 'react';
import useInitialLoad from '../../hooks/useInitialLoad';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import BotaoPrimario, { BotaoOutline, BotaoTexto } from '../BotaoPrimario/BotaoPrimario';
import * as avaliacoesService from '../../services/avaliacoesService';
import { formatarDataSimples, hojeISO } from '../../utils';
import ComparadorFotos from './ComparadorFotos';
import OndasVazio from '../EstadoVisual/OndasVazio';
import './SecaoAvaliacoesAluno.css';

function criarEstadoInicialFormulario(avaliacao = null) {
  const hf = avaliacao?.historico_familiar || avaliacoesService.HISTORICO_PADRAO;
  const hp = avaliacao?.historico_pessoal || avaliacoesService.HISTORICO_PADRAO;

  return {
    data_avaliacao: avaliacao?.data_avaliacao || hojeISO(),
    sexo: avaliacao?.sexo || '',
    idade: avaliacao?.idade ?? '',
    data_nascimento: avaliacao?.data_nascimento || '',
    endereco: avaliacao?.endereco || '',
    profissao: avaliacao?.profissao || '',
    diagnostico_clinico: avaliacao?.diagnostico_clinico || '',
    qp: avaliacao?.qp || '',
    hda: avaliacao?.hda || '',
    dor: avaliacao?.dor || '',
    eva: avaliacao?.eva ?? '',
    periodo_dia: avaliacao?.periodo_dia || '',
    melhora_piora_com: avaliacao?.melhora_piora_com || '',
    medicamentos_em_uso: avaliacao?.medicamentos_em_uso || '',
    historico_familiar: {
      doenca_cardiaca: Boolean(hf.doenca_cardiaca),
      has: Boolean(hf.has),
      diabetes: Boolean(hf.diabetes),
      doenca_neurologica: Boolean(hf.doenca_neurologica),
      qual_neurologica: hf.qual_neurologica || '',
      outra: hf.outra || '',
    },
    historico_pessoal: {
      doenca_cardiaca: Boolean(hp.doenca_cardiaca),
      has: Boolean(hp.has),
      diabetes: Boolean(hp.diabetes),
      doenca_neurologica: Boolean(hp.doenca_neurologica),
      qual_neurologica: hp.qual_neurologica || '',
      outra: hp.outra || '',
    },
    cirurgia_recente: avaliacao?.cirurgia_recente || '',
    fisioterapia: avaliacao?.fisioterapia || '',
    exame_fisico: avaliacao?.exame_fisico || '',
    svv: avaliacao?.svv || '',
    data_foto_depois: avaliacao?.data_foto_depois || hojeISO(),
  };
}

export default function SecaoAvaliacoesAluno({ alunoId, alunoNome }) {
  const [avaliacoes, setAvaliacoes] = useState([]);
  const [selecionadaId, setSelecionadaId] = useState(null);
  const [carregandoLista, setCarregandoLista] = useState(true);
  const [erroLista, setErroLista] = useState('');

  // Cache de imagens privadas carregadas sob demanda { [avaliacaoId]: { antes: dataUri, depois: dataUri, carregando: bool } }
  const [imagensCache, setImagensCache] = useState({});

  // Estado do Modal (Nova Ficha / Editar Ficha / Anexar Foto "Depois")
  const [modalAberto, setModalAberto] = useState(false);
  const [modoModal, setModoModal] = useState('criar'); // 'criar' | 'editar' | 'depois'
  const [avaliacaoEmEdicao, setAvaliacaoEmEdicao] = useState(null);
  const [form, setForm] = useState(() => criarEstadoInicialFormulario(null));
  const [fotoAntesPreview, setFotoAntesPreview] = useState(null);
  const [fotoDepoisPreview, setFotoDepoisPreview] = useState(null);
  const [salvando, setSalvando] = useState(false);
  const [erroModal, setErroModal] = useState('');
  const [avisoSucesso, setAvisoSucesso] = useState('');

  const carregarAvaliacoes = useCallback(async (isCurrent = () => true) => {
    setCarregandoLista(true);
    setErroLista('');
    try {
      const lista = await avaliacoesService.listarPorAluno(alunoId);
      if (!isCurrent()) return;
      setAvaliacoes(lista);
      if (lista.length > 0) {
        setSelecionadaId((atual) => (
          atual && lista.some((av) => av.id === atual) ? atual : lista[0].id
        ));
      } else {
        setSelecionadaId(null);
      }
    } catch (err) {
      if (!isCurrent()) return;
      setErroLista(err.message || 'Não foi possível carregar as avaliações.');
    } finally {
      if (isCurrent()) setCarregandoLista(false);
    }
  }, [alunoId]);

  useInitialLoad(carregarAvaliacoes);

  const avaliacaoSelecionada = avaliacoes.find((a) => a.id === selecionadaId) || avaliacoes[0] || null;

  // Carrega imagens privadas (Antes e Depois) quando uma avaliação é selecionada
  useEffect(() => {
    if (!avaliacaoSelecionada) return;
    const avId = avaliacaoSelecionada.id;
    const jaNoCache = imagensCache[avId];
    if (jaNoCache && !jaNoCache.precisaRecarregar) return;

    let ativo = true;
    Promise.resolve().then(async () => {
      if (!ativo) return;
      setImagensCache((prev) => ({
        ...prev,
        [avId]: { ...(prev[avId] || {}), carregando: true, precisaRecarregar: false },
      }));

      const [uriAntes, uriDepois] = await Promise.all([
        avaliacaoSelecionada.possui_foto_antes
          ? avaliacoesService.obterImagemPrivada(avId, 'antes').catch(() => null)
          : Promise.resolve(null),
        avaliacaoSelecionada.possui_foto_depois
          ? avaliacoesService.obterImagemPrivada(avId, 'depois').catch(() => null)
          : Promise.resolve(null),
      ]);

      // Guarda mesmo que o efeito já tenha sido limpo: marcar "carregando" o reexecuta, e o dado é por avaliação.
      setImagensCache((prev) => ({
        ...prev,
        [avId]: {
          antes: uriAntes || prev[avId]?.antes || null,
          depois: uriDepois || prev[avId]?.depois || null,
          carregando: false,
          precisaRecarregar: false,
        },
      }));
    });

    return () => {
      ativo = false;
    };
  }, [avaliacaoSelecionada, imagensCache]);

  const abrirModalNovaFicha = () => {
    setModoModal('criar');
    setAvaliacaoEmEdicao(null);
    setForm(criarEstadoInicialFormulario(null));
    setFotoAntesPreview(null);
    setFotoDepoisPreview(null);
    setErroModal('');
    setModalAberto(true);
  };

  const abrirModalEditarFicha = (av) => {
    setModoModal('editar');
    setAvaliacaoEmEdicao(av);
    setForm(criarEstadoInicialFormulario(av));
    setFotoAntesPreview(null);
    setFotoDepoisPreview(null);
    setErroModal('');
    setModalAberto(true);
  };

  const abrirModalAdicionarDepois = (av) => {
    setModoModal('depois');
    setAvaliacaoEmEdicao(av);
    setForm(criarEstadoInicialFormulario(av));
    setFotoAntesPreview(null);
    setFotoDepoisPreview(null);
    setErroModal('');
    setModalAberto(true);
  };

  const handleSelecionarImagem = async (evento, tipo) => {
    const arquivo = evento.target.files?.[0];
    if (!arquivo) return;
    setErroModal('');
    try {
      const base64Comprimido = await avaliacoesService.comprimirImagemParaBase64(arquivo);
      if (tipo === 'antes') {
        setFotoAntesPreview(base64Comprimido);
      } else {
        setFotoDepoisPreview(base64Comprimido);
      }
    } catch (err) {
      setErroModal(err.message || 'Erro ao processar a foto selecionada.');
    }
  };

  const atualizarCampo = (chave, valor) => {
    setForm((prev) => ({ ...prev, [chave]: valor }));
  };

  const atualizarHistorico = (bloco, chave, valor) => {
    setForm((prev) => ({
      ...prev,
      [bloco]: {
        ...prev[bloco],
        [chave]: valor,
      },
    }));
  };

  const handleSalvarAvaliacao = async (e) => {
    e.preventDefault();
    if (salvando) return;
    setErroModal('');
    setAvisoSucesso('');

    if (modoModal === 'depois' && !fotoDepoisPreview) {
      setErroModal('Selecione a foto de evolução ("Depois") antes de salvar.');
      return;
    }

    setSalvando(true);
    try {
      const payload = {
        ...form,
        idade: form.idade !== '' ? Number(form.idade) : null,
        eva: form.eva !== '' ? Number(form.eva) : null,
      };

      if (fotoAntesPreview) {
        payload.foto_antes_base64 = fotoAntesPreview;
      }
      if (fotoDepoisPreview) {
        payload.foto_depois_base64 = fotoDepoisPreview;
      }

      let resposta;
      if (modoModal === 'criar') {
        resposta = await avaliacoesService.criar(alunoId, payload);
      } else {
        resposta = await avaliacoesService.atualizar(avaliacaoEmEdicao.id, payload);
      }

      const avSalva = resposta?.dados;
      if (avSalva?.id) {
        setImagensCache((prev) => ({
          ...prev,
          [avSalva.id]: {
            antes: fotoAntesPreview || prev[avSalva.id]?.antes || null,
            depois: fotoDepoisPreview || prev[avSalva.id]?.depois || null,
            carregando: false,
            precisaRecarregar: true,
          },
        }));
        setSelecionadaId(avSalva.id);
      }

      if (resposta?.aviso) {
        setAvisoSucesso(resposta.aviso);
      } else {
        setAvisoSucesso('Ficha de avaliação e PDF sincronizados com sucesso!');
      }

      setModalAberto(false);
      await carregarAvaliacoes();
    } catch (err) {
      setErroModal(err.message || 'Erro ao salvar a ficha de avaliação.');
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluirAvaliacao = async (av) => {
    if (!av || salvando) return;
    if (!window.confirm(`Deseja excluir a ficha de avaliação de ${formatarDataSimples(av.data_avaliacao)}?`)) {
      return;
    }
    setSalvando(true);
    try {
      await avaliacoesService.remover(av.id);
      await carregarAvaliacoes();
    } catch (err) {
      setErroLista(err.message || 'Não foi possível excluir a avaliação.');
    } finally {
      setSalvando(false);
    }
  };

  const fotosAtuais = avaliacaoSelecionada ? (imagensCache[avaliacaoSelecionada.id] || {}) : {};

  return (
    <section
      className="detalhe-aluno__info secao-avaliacoes fade-slide-up"
      style={{ animationDelay: '175ms' }}
      aria-label="Avaliações físicas e evolução Antes e Depois"
    >
      <div className="secao-avaliacoes__topo">
        <div className="secao-avaliacoes__titulo-bloco">
          <span aria-hidden="true" className="material-icons-outlined secao-avaliacoes__icone">
            assignment_ind
          </span>
          <div>
            <h3>Ficha de Avaliação &amp; Antes e Depois</h3>
            <p>Acompanhamento clínico, evolução fotográfica e PDF no Google Drive</p>
          </div>
        </div>
        <BotaoPrimario
          texto="Nova Avaliação"
          icone="add_a_photo"
          onClick={abrirModalNovaFicha}
        />
      </div>

      {avisoSucesso && (
        <div className="secao-avaliacoes__aviso" role="status">
          <span aria-hidden="true" className="material-icons-outlined">check_circle</span>
          <span>{avisoSucesso}</span>
        </div>
      )}

      {erroLista && (
        <p className="form-error" role="alert">{erroLista}</p>
      )}

      {carregandoLista ? (
        <div className="secao-avaliacoes__vazio">
          <p>Carregando fichas de avaliação...</p>
        </div>
      ) : avaliacoes.length === 0 ? (
        <div className="secao-avaliacoes__vazio">
          <OndasVazio icone="photo_camera" />
          <p>Nenhuma ficha de avaliação registrada para {alunoNome || 'este aluno'}.</p>
          <small>
            Inicie a ficha com a foto do <strong>&ldquo;Antes&rdquo;</strong> e adicione a foto do{' '}
            <strong>&ldquo;Depois&rdquo;</strong> conforme a evolução nas aulas.
          </small>
        </div>
      ) : (
        <>
          {avaliacoes.length > 1 && (
            <div className="secao-avaliacoes__seletor" role="tablist" aria-label="Histórico de fichas de avaliação">
              {avaliacoes.map((av, idx) => {
                const ativa = av.id === avaliacaoSelecionada?.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    role="tab"
                    aria-selected={ativa}
                    className={`secao-avaliacoes__tab ${ativa ? 'secao-avaliacoes__tab--ativa' : ''}`}
                    onClick={() => setSelecionadaId(av.id)}
                  >
                    Avaliação #{avaliacoes.length - idx} ({formatarDataSimples(av.data_avaliacao)})
                  </button>
                );
              })}
            </div>
          )}

          {avaliacaoSelecionada && (
            <div className="secao-avaliacoes__painel">
              <ComparadorFotos avaliacoes={avaliacoes} alunoNome={alunoNome} />

              {/* Painel Visual Antes x Depois */}
              <div className="secao-avaliacoes__comparador">
                <div className="secao-avaliacoes__foto-card">
                  <div className="secao-avaliacoes__foto-header">
                    <span className="secao-avaliacoes__foto-tag secao-avaliacoes__foto-tag--antes">
                      ANTES (INICIAL)
                    </span>
                    <small>
                      {formatarDataSimples(avaliacaoSelecionada.data_foto_antes || avaliacaoSelecionada.data_avaliacao)}
                    </small>
                  </div>
                  <div className="secao-avaliacoes__foto-moldura">
                    {fotosAtuais.carregando && !fotosAtuais.antes ? (
                      <span className="secao-avaliacoes__foto-status">Carregando foto inicial...</span>
                    ) : fotosAtuais.antes ? (
                      <img
                        src={fotosAtuais.antes}
                        alt={`Foto Antes de ${alunoNome}`}
                        className="secao-avaliacoes__img"
                      />
                    ) : (
                      <div className="secao-avaliacoes__sem-foto">
                        <span aria-hidden="true" className="material-icons-outlined">person_outline</span>
                        <span>Sem foto inicial anexada</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="secao-avaliacoes__foto-card">
                  <div className="secao-avaliacoes__foto-header">
                    <span className="secao-avaliacoes__foto-tag secao-avaliacoes__foto-tag--depois">
                      DEPOIS (EVOLUÇÃO)
                    </span>
                    <small>
                      {avaliacaoSelecionada.data_foto_depois
                        ? formatarDataSimples(avaliacaoSelecionada.data_foto_depois)
                        : 'Pendente'}
                    </small>
                  </div>
                  <div className="secao-avaliacoes__foto-moldura">
                    {fotosAtuais.carregando && !fotosAtuais.depois ? (
                      <span className="secao-avaliacoes__foto-status">Carregando foto de evolução...</span>
                    ) : fotosAtuais.depois ? (
                      <img
                        src={fotosAtuais.depois}
                        alt={`Foto Depois de ${alunoNome}`}
                        className="secao-avaliacoes__img"
                      />
                    ) : (
                      <div className="secao-avaliacoes__sem-foto">
                        <span aria-hidden="true" className="material-icons-outlined">add_photo_alternate</span>
                        <span>Aguardando foto do &ldquo;Depois&rdquo;</span>
                        <BotaoOutline
                          texto="Adicionar Foto Depois"
                          icone="upload"
                          onClick={() => abrirModalAdicionarDepois(avaliacaoSelecionada)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Resumo Clínico Rápido da Ficha */}
              <div className="secao-avaliacoes__resumo-clinico">
                <div className="secao-avaliacoes__resumo-grid">
                  <div>
                    <small>Diagnóstico Clínico</small>
                    <strong>{avaliacaoSelecionada.diagnostico_clinico || 'Não informado'}</strong>
                  </div>
                  <div>
                    <small>Queixa Principal (QP)</small>
                    <strong>{avaliacaoSelecionada.qp || 'Não informada'}</strong>
                  </div>
                  <div>
                    <small>Dor / EVA (0-10)</small>
                    <strong>
                      {avaliacaoSelecionada.dor || '—'}
                      {avaliacaoSelecionada.eva !== null && avaliacaoSelecionada.eva !== undefined
                        ? ` (EVA: ${avaliacaoSelecionada.eva}/10)`
                        : ''}
                    </strong>
                  </div>
                  <div>
                    <small>Exame Físico</small>
                    <strong>{avaliacaoSelecionada.exame_fisico || 'Não informado'}</strong>
                  </div>
                </div>
              </div>

              {/* Ações: Abrir PDF no Drive, Abrir Pasta no Drive, Editar Ficha, Atualizar Foto Depois */}
              <div className="secao-avaliacoes__acoes">
                {avaliacaoSelecionada.pdf_url && (
                  <a
                    href={avaliacaoSelecionada.pdf_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="secao-avaliacoes__link-drive secao-avaliacoes__link-drive--pdf"
                  >
                    <span aria-hidden="true" className="material-icons-outlined">picture_as_pdf</span>
                    Abrir PDF da Avaliação
                  </a>
                )}
                {avaliacaoSelecionada.drive_folder_url && (
                  <a
                    href={avaliacaoSelecionada.drive_folder_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="secao-avaliacoes__link-drive"
                  >
                    <span aria-hidden="true" className="material-icons-outlined">folder_shared</span>
                    Pasta no Google Drive
                  </a>
                )}
                <BotaoOutline
                  texto="Atualizar Foto Depois"
                  icone="compare"
                  onClick={() => abrirModalAdicionarDepois(avaliacaoSelecionada)}
                />
                <BotaoOutline
                  texto="Editar Ficha"
                  icone="edit_note"
                  onClick={() => abrirModalEditarFicha(avaliacaoSelecionada)}
                />
                <BotaoTexto
                  texto="Excluir avaliação"
                  cor="erro"
                  onClick={() => handleExcluirAvaliacao(avaliacaoSelecionada)}
                />
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Completo da Ficha de Avaliação / Evolução */}
      <ModalFormulario
        titulo={
          modoModal === 'criar'
            ? 'Nova Ficha de Avaliação'
            : modoModal === 'depois'
              ? 'Anexar Foto de Evolução ("Depois")'
              : 'Editar Ficha de Avaliação'
        }
        aberto={modalAberto}
        ocupado={salvando}
        onFechar={() => setModalAberto(false)}
        rodape={
          <BotaoPrimario
            texto={salvando ? 'Gerando PDF no Drive...' : 'Salvar e Gerar PDF'}
            tipo="submit"
            form="form-ficha-avaliacao"
            carregando={salvando}
          />
        }
      >
        <form
          id="form-ficha-avaliacao"
          onSubmit={handleSalvarAvaliacao}
          className="form-ficha-avaliacao"
        >
          <fieldset disabled={salvando} className="form-fields">
            {erroModal && <p className="form-error" role="alert">{erroModal}</p>}

            {modoModal !== 'depois' && (
              <>
                <h4 className="form-ficha-avaliacao__subtitulo">1. Identificação e Dados Clínicos</h4>
                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Data da Avaliação</span>
                    <input
                      type="date"
                      value={form.data_avaliacao}
                      onChange={(e) => atualizarCampo('data_avaliacao', e.target.value)}
                      required
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Sexo</span>
                    <select
                      value={form.sexo}
                      onChange={(e) => atualizarCampo('sexo', e.target.value)}
                    >
                      <option value="">Selecione</option>
                      <option value="F">Feminino (F)</option>
                      <option value="M">Masculino (M)</option>
                    </select>
                  </label>
                </div>

                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Idade</span>
                    <input
                      type="number"
                      min="0"
                      max="130"
                      value={form.idade}
                      onChange={(e) => atualizarCampo('idade', e.target.value)}
                      placeholder="Ex.: 34"
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Data de Nascimento</span>
                    <input
                      type="date"
                      value={form.data_nascimento}
                      onChange={(e) => atualizarCampo('data_nascimento', e.target.value)}
                    />
                  </label>
                </div>

                <label className="form-ficha-avaliacao__campo">
                  <span>Endereço</span>
                  <input
                    type="text"
                    value={form.endereco}
                    onChange={(e) => atualizarCampo('endereco', e.target.value)}
                    placeholder="Rua, número, bairro"
                  />
                </label>

                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Profissão</span>
                    <input
                      type="text"
                      value={form.profissao}
                      onChange={(e) => atualizarCampo('profissao', e.target.value)}
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Diagnóstico Clínico</span>
                    <input
                      type="text"
                      value={form.diagnostico_clinico}
                      onChange={(e) => atualizarCampo('diagnostico_clinico', e.target.value)}
                    />
                  </label>
                </div>

                <h4 className="form-ficha-avaliacao__subtitulo">2. Anamnese e Dor</h4>
                <label className="form-ficha-avaliacao__campo">
                  <span>QP (Queixa Principal)</span>
                  <textarea
                    rows={2}
                    value={form.qp}
                    onChange={(e) => atualizarCampo('qp', e.target.value)}
                  />
                </label>

                <label className="form-ficha-avaliacao__campo">
                  <span>HDA (História da Doença Atual)</span>
                  <textarea
                    rows={3}
                    value={form.hda}
                    onChange={(e) => atualizarCampo('hda', e.target.value)}
                  />
                </label>

                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Dor (Localização/Tipo)</span>
                    <input
                      type="text"
                      value={form.dor}
                      onChange={(e) => atualizarCampo('dor', e.target.value)}
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>EVA (0 a 10)</span>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      value={form.eva}
                      onChange={(e) => atualizarCampo('eva', e.target.value)}
                    />
                  </label>
                </div>

                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Período do Dia</span>
                    <input
                      type="text"
                      value={form.periodo_dia}
                      onChange={(e) => atualizarCampo('periodo_dia', e.target.value)}
                      placeholder="Manhã, tarde, noite..."
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Melhora ou Piora com</span>
                    <input
                      type="text"
                      value={form.melhora_piora_com}
                      onChange={(e) => atualizarCampo('melhora_piora_com', e.target.value)}
                    />
                  </label>
                </div>

                <label className="form-ficha-avaliacao__campo">
                  <span>Medicamentos em Uso</span>
                  <textarea
                    rows={2}
                    value={form.medicamentos_em_uso}
                    onChange={(e) => atualizarCampo('medicamentos_em_uso', e.target.value)}
                  />
                </label>

                <h4 className="form-ficha-avaliacao__subtitulo">3. Histórico Familiar</h4>
                <div className="form-ficha-avaliacao__checkboxes">
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_familiar.doenca_cardiaca}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'doenca_cardiaca', e.target.checked)}
                    />
                    Doença Cardíaca
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_familiar.has}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'has', e.target.checked)}
                    />
                    HAS
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_familiar.diabetes}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'diabetes', e.target.checked)}
                    />
                    Diabetes
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_familiar.doenca_neurologica}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'doenca_neurologica', e.target.checked)}
                    />
                    Doença Neurológica
                  </label>
                </div>
                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Qual Doença Neurológica (Familiar)</span>
                    <input
                      type="text"
                      value={form.historico_familiar.qual_neurologica}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'qual_neurologica', e.target.value)}
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Outra (Familiar)</span>
                    <input
                      type="text"
                      value={form.historico_familiar.outra}
                      onChange={(e) => atualizarHistorico('historico_familiar', 'outra', e.target.value)}
                    />
                  </label>
                </div>

                <h4 className="form-ficha-avaliacao__subtitulo">4. Histórico Pessoal</h4>
                <div className="form-ficha-avaliacao__checkboxes">
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_pessoal.doenca_cardiaca}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'doenca_cardiaca', e.target.checked)}
                    />
                    Doença Cardíaca
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_pessoal.has}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'has', e.target.checked)}
                    />
                    HAS
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_pessoal.diabetes}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'diabetes', e.target.checked)}
                    />
                    Diabetes
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={form.historico_pessoal.doenca_neurologica}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'doenca_neurologica', e.target.checked)}
                    />
                    Doença Neurológica
                  </label>
                </div>
                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Qual Doença Neurológica (Pessoal)</span>
                    <input
                      type="text"
                      value={form.historico_pessoal.qual_neurologica}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'qual_neurologica', e.target.value)}
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Outra (Pessoal)</span>
                    <input
                      type="text"
                      value={form.historico_pessoal.outra}
                      onChange={(e) => atualizarHistorico('historico_pessoal', 'outra', e.target.value)}
                    />
                  </label>
                </div>

                <h4 className="form-ficha-avaliacao__subtitulo">5. Cirurgia, Fisioterapia, Ex. Físico e SVV</h4>
                <div className="form-ficha-avaliacao__linha-dupla">
                  <label className="form-ficha-avaliacao__campo">
                    <span>Cirurgia Recente</span>
                    <input
                      type="text"
                      value={form.cirurgia_recente}
                      onChange={(e) => atualizarCampo('cirurgia_recente', e.target.value)}
                    />
                  </label>
                  <label className="form-ficha-avaliacao__campo">
                    <span>Fisioterapia</span>
                    <input
                      type="text"
                      value={form.fisioterapia}
                      onChange={(e) => atualizarCampo('fisioterapia', e.target.value)}
                    />
                  </label>
                </div>

                <label className="form-ficha-avaliacao__campo">
                  <span>Ex. Físico</span>
                  <textarea
                    rows={2}
                    value={form.exame_fisico}
                    onChange={(e) => atualizarCampo('exame_fisico', e.target.value)}
                  />
                </label>

                <label className="form-ficha-avaliacao__campo">
                  <span>SVV (Sinais Vitais)</span>
                  <input
                    type="text"
                    value={form.svv}
                    onChange={(e) => atualizarCampo('svv', e.target.value)}
                  />
                </label>
              </>
            )}

            <h4 className="form-ficha-avaliacao__subtitulo">
              {modoModal === 'depois' ? 'Foto de Evolução ("Depois")' : '6. Fotos de Avaliação (Antes e Depois)'}
            </h4>

            {modoModal !== 'depois' && (
              <div className="form-ficha-avaliacao__upload-box">
                <label className="form-ficha-avaliacao__campo">
                  <span>Foto Inicial (&ldquo;Antes&rdquo;)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleSelecionarImagem(e, 'antes')}
                  />
                </label>
                {fotoAntesPreview && (
                  <img
                    src={fotoAntesPreview}
                    alt="Pré-visualização da foto Antes"
                    className="form-ficha-avaliacao__preview"
                  />
                )}
              </div>
            )}

            {(modoModal === 'depois' || modoModal === 'editar') && (
              <div className="form-ficha-avaliacao__upload-box">
                <label className="form-ficha-avaliacao__campo">
                  <span>Data da Foto &ldquo;Depois&rdquo;</span>
                  <input
                    type="date"
                    value={form.data_foto_depois}
                    onChange={(e) => atualizarCampo('data_foto_depois', e.target.value)}
                  />
                </label>
                <label className="form-ficha-avaliacao__campo">
                  <span>Foto de Evolução (&ldquo;Depois&rdquo;)</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => handleSelecionarImagem(e, 'depois')}
                  />
                </label>
                {fotoDepoisPreview && (
                  <img
                    src={fotoDepoisPreview}
                    alt="Pré-visualização da foto Depois"
                    className="form-ficha-avaliacao__preview"
                  />
                )}
              </div>
            )}
          </fieldset>
        </form>
      </ModalFormulario>
    </section>
  );
}
