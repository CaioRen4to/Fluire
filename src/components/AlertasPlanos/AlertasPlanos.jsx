import { useCallback, useEffect, useRef, useState } from 'react';
import BotaoPrimario, { BotaoOutline } from '../BotaoPrimario/BotaoPrimario';
import ModalFormulario from '../ModalFormulario/ModalFormulario';
import * as financeiroService from '../../services/financeiroService';
import { formatarDataCivil, formatarMoeda, mesDaDataCivil, rotuloMes } from '../../utils/financeiro';
import { avisoInicioAjustado, inicioPrevistoRenovacao, mensagemErroRenovacao } from '../../utils/pagamentos';
import './AlertasPlanos.css';

const VISIVEIS = 3;

function prazo(item) {
  const dias = Number(item.dias_restantes);
  if (item.alerta === 'encerrado') return `Encerrado em ${formatarDataCivil(item.fim_em)}`;
  if (dias === 0) return 'Vence hoje';
  return `Vence em ${dias} ${dias === 1 ? 'dia' : 'dias'} (${formatarDataCivil(item.fim_em)})`;
}

/**
 * Planos vencendo/encerrados com renovação em um clique (com confirmação).
 * Só monte para perfis de gestão. `alunoId` restringe a um aluno; mudar `versao` recarrega.
 */
export default function AlertasPlanos({ alunoId, versao = 0, onRenovado }) {
  const [alertas, setAlertas] = useState([]);
  const [erroCarga, setErroCarga] = useState('');
  const [todos, setTodos] = useState(false);
  const [alvo, setAlvo] = useState(null);
  const [renovando, setRenovando] = useState(false);
  const [erro, setErro] = useState('');
  const [resultado, setResultado] = useState(null);
  const emEnvio = useRef(false);

  const carregar = useCallback(async (ativo = () => true) => {
    try {
      const resposta = await financeiroService.listarAlertasPlanos(30);
      if (!ativo()) return;
      setAlertas(Array.isArray(resposta?.alertas) ? resposta.alertas : []);
      setErroCarga('');
    } catch (e) {
      if (ativo()) setErroCarga(e.message || 'Não foi possível carregar os alertas de planos.');
    }
  }, []);

  useEffect(() => {
    let ativo = true;
    Promise.resolve().then(() => carregar(() => ativo));
    return () => { ativo = false; };
  }, [carregar, versao]);

  const doAluno = alunoId == null ? alertas : alertas.filter((item) => String(item.aluno_id) === String(alunoId));
  const lista = todos ? doAluno : doAluno.slice(0, VISIVEIS);

  const fechar = () => { if (!emEnvio.current) { setAlvo(null); setErro(''); } };

  const atualizarTudo = () => Promise.allSettled([carregar(), Promise.resolve().then(() => onRenovado?.())]);

  const renovar = async () => {
    if (emEnvio.current || !alvo) return;
    emEnvio.current = true;
    setRenovando(true);
    setErro('');
    try {
      const contrato = await financeiroService.renovarPlanoAluno(alvo.aluno_id, alvo.aluno_plano_id);
      setResultado({
        texto: `Plano de ${alvo.aluno_nome} renovado a partir de ${rotuloMes(mesDaDataCivil(contrato?.inicio_em))}.`,
        aviso: avisoInicioAjustado(contrato),
      });
      setAlvo(null);
      await atualizarTudo();
    } catch (e) {
      if (e.codigo === 'JA_RENOVADO') {
        setResultado({ texto: mensagemErroRenovacao(e), aviso: '' });
        setAlvo(null);
        await atualizarTudo();
      } else setErro(mensagemErroRenovacao(e));
    } finally {
      emEnvio.current = false;
      setRenovando(false);
    }
  };

  if (!erroCarga && !doAluno.length && !resultado) return null;
  const previsto = alvo ? inicioPrevistoRenovacao(alvo.fim_em, alvo.dia_vencimento) : '';

  return (
    <section className="alertas-planos" aria-label="Planos vencendo ou encerrados">
      {(doAluno.length > 0 || erroCarga) && (
        <header className="alertas-planos__topo">
          <span aria-hidden="true" className="material-icons-outlined">event_busy</span>
          <h2>Planos vencendo/encerrados</h2>
          {doAluno.length > 0 && <span className="alertas-planos__total">{doAluno.length}</span>}
        </header>
      )}
      {resultado && (
        <div className="alertas-planos__resultado" role="status">
          <p>{resultado.texto}{resultado.aviso && <strong> {resultado.aviso}</strong>}</p>
          <button type="button" onClick={() => setResultado(null)}>Entendi</button>
        </div>
      )}
      {erroCarga && (
        <div className="alertas-planos__erro" role="alert">
          <p>{erroCarga}</p>
          <button type="button" onClick={() => carregar()}>Tentar novamente</button>
        </div>
      )}
      {lista.length > 0 && (
        <ul className="alertas-planos__lista">
          {lista.map((item) => (
            <li key={item.aluno_plano_id}>
              <div>
                <strong>{item.aluno_nome}</strong>
                <span>{item.plano_nome}{item.plano_ativo === false ? ' (plano inativo)' : ''}</span>
                <span className="alertas-planos__prazo">{prazo(item)}</span>
              </div>
              <button type="button" className="alertas-planos__renovar" aria-label={`Renovar plano de ${item.aluno_nome}`} onClick={() => { setAlvo(item); setErro(''); setResultado(null); }}>Renovar</button>
            </li>
          ))}
        </ul>
      )}
      {doAluno.length > VISIVEIS && (
        <button type="button" className="alertas-planos__mais" aria-expanded={todos} onClick={() => setTodos((v) => !v)}>
          {todos ? 'Mostrar menos' : `Ver todos (${doAluno.length})`}
        </button>
      )}

      <ModalFormulario
        titulo="Renovar plano"
        aberto={Boolean(alvo)}
        ocupado={renovando}
        onFechar={fechar}
        rodape={(
          <div className="alertas-planos__acoes-modal">
            <BotaoOutline texto="Cancelar" disabled={renovando} onClick={fechar} />
            <BotaoPrimario texto="Confirmar renovação" icone="autorenew" carregando={renovando} onClick={renovar} />
          </div>
        )}
      >
        {alvo && (
          <div className="alertas-planos__confirmacao">
            {erro && <p className="form-error" role="alert">{erro}</p>}
            <dl>
              <div><dt>Aluno</dt><dd>{alvo.aluno_nome}</dd></div>
              <div><dt>Plano</dt><dd>{alvo.plano_nome}</dd></div>
              <div><dt>Valor do ciclo (atual)</dt><dd>{formatarMoeda(alvo.valor_ciclo)}</dd></div>
              <div><dt>Início previsto</dt><dd>{formatarDataCivil(previsto)}</dd></div>
              <div><dt>Dia de vencimento</dt><dd>{alvo.dia_vencimento}</dd></div>
            </dl>
            <p>A data de início é uma previsão; o sistema confirma a data ao renovar.</p>
          </div>
        )}
      </ModalFormulario>
    </section>
  );
}
