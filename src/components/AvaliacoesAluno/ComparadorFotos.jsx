import { useEffect, useRef, useState } from 'react';
import { BotaoOutline } from '../BotaoPrimario/BotaoPrimario';
import * as avaliacoesService from '../../services/avaliacoesService';
import { formatarDataSimples } from '../../utils';
import { fotosComparaveis, percentualDaTecla, percentualDoPonteiro } from '../../utils/polimento';
import './ComparadorFotos.css';

const rotulo = (foto) => `${foto.tipo === 'antes' ? 'Antes' : 'Depois'} · ${formatarDataSimples(foto.data)}`;

function Slider({ esquerda, direita, alunoNome }) {
  const [posicao, setPosicao] = useState(50);
  const moldura = useRef(null);
  const arrastar = (evento) => {
    const caixa = moldura.current.getBoundingClientRect();
    setPosicao(percentualDoPonteiro(evento.clientX, caixa.left, caixa.width));
  };

  return (
    <div
      ref={moldura}
      className="comparador__moldura"
      onPointerDown={(evento) => {
        if (evento.button !== 0) return;
        evento.currentTarget.setPointerCapture(evento.pointerId);
        arrastar(evento);
      }}
      onPointerMove={(evento) => { if (evento.currentTarget.hasPointerCapture(evento.pointerId)) arrastar(evento); }}
    >
      <img src={direita.src} alt={`Foto de ${alunoNome}: ${rotulo(direita)}`} draggable="false" />
      <img src={esquerda.src} alt={`Foto de ${alunoNome}: ${rotulo(esquerda)}`} draggable="false" className="comparador__cima" style={{ clipPath: `inset(0 ${100 - posicao}% 0 0)` }} />
      <div
        className="comparador__divisor"
        style={{ left: `${posicao}%` }}
        role="slider"
        tabIndex={0}
        aria-label="Divisória entre as duas fotos"
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={posicao}
        aria-valuetext={`${posicao}% da primeira foto, ${100 - posicao}% da segunda`}
        onKeyDown={(evento) => {
          const nova = percentualDaTecla(posicao, evento.key);
          if (nova === null) return;
          evento.preventDefault();
          setPosicao(nova);
        }}
      >
        <span aria-hidden="true" className="material-icons">code</span>
      </div>
    </div>
  );
}

/** Aparece só com 2+ fotos; as imagens são privadas e carregam apenas quando o comparador abre. */
export default function ComparadorFotos({ avaliacoes, alunoNome }) {
  const fotos = fotosComparaveis(avaliacoes);
  const [aberto, setAberto] = useState(false);
  const [escolha, setEscolha] = useState({ a: '', b: '' });
  const [imagens, setImagens] = useState({});
  const pedidos = useRef(new Set());
  // Respostas de uma abertura anterior são descartadas.
  const abertura = useRef(0);

  const a = fotos.find((foto) => foto.chave === escolha.a) || fotos[0];
  const b = fotos.find((foto) => foto.chave === escolha.b) || fotos.at(-1);
  // O cache vale só com o comparador aberto: fechar descarta, e uma foto trocada recarrega.
  const cache = (foto) => `${foto.chave}:${foto.data}`;
  const itemA = aberto && fotos.length >= 2 ? cache(a) : '';
  const itemB = aberto && fotos.length >= 2 ? cache(b) : '';

  useEffect(() => {
    [itemA, itemB].forEach((item) => {
      if (!item || pedidos.current.has(item)) return;
      pedidos.current.add(item);
      const [avaliacaoId, tipo] = item.split(':');
      const vez = abertura.current;
      avaliacoesService.obterImagemPrivada(avaliacaoId, tipo)
        .catch(() => null)
        .then((src) => { if (vez === abertura.current) setImagens((atual) => ({ ...atual, [item]: src })); });
    });
  }, [itemA, itemB]);

  const alternar = () => {
    if (aberto) {
      abertura.current += 1;
      pedidos.current.clear();
      setImagens({});
    }
    setAberto(!aberto);
  };

  if (fotos.length < 2) return null;

  const carregando = aberto && [a, b].some((foto) => imagens[cache(foto)] === undefined);
  const falhou = aberto && !carregando && [a, b].some((foto) => !imagens[cache(foto)]);
  const seletor = (lado, atual, texto) => (
    <label className="comparador__campo">
      <span>{texto}</span>
      <select value={atual.chave} onChange={(evento) => setEscolha({ a: a.chave, b: b.chave, [lado]: evento.target.value })}>
        {fotos.map((foto) => <option key={foto.chave} value={foto.chave}>{rotulo(foto)}</option>)}
      </select>
    </label>
  );

  return (
    <div className="comparador">
      <BotaoOutline texto={aberto ? 'Fechar comparador' : 'Comparar fotos'} icone="compare" aria-expanded={aberto} onClick={alternar} />
      {aberto && (
        <div className="comparador__painel">
          <div className="comparador__seletores">
            {seletor('a', a, 'Foto da esquerda')}
            {seletor('b', b, 'Foto da direita')}
          </div>
          {carregando && <p role="status">Carregando fotos...</p>}
          {falhou && <p role="alert">Não foi possível carregar uma das fotos. Feche o comparador e tente de novo.</p>}
          {!carregando && !falhou && (
            <>
              <Slider esquerda={{ ...a, src: imagens[cache(a)] }} direita={{ ...b, src: imagens[cache(b)] }} alunoNome={alunoNome} />
              <p className="comparador__ajuda">Arraste a divisória ou use as setas do teclado.</p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
