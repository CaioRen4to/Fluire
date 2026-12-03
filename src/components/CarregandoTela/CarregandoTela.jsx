import { Component, Suspense } from 'react';
import Esqueleto from '../Esqueleto/Esqueleto';
import { EstadoErro } from '../EstadoVisual/EstadoVisual';
import './CarregandoTela.css';

// Download do chunk falhou (sem rede ou versão nova publicada): recarregar busca os arquivos atuais.
class ErroDeCarga extends Component {
  state = { falhou: false };

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  render() {
    if (!this.state.falhou) return this.props.children;
    return (
      <div className="carregando-tela carregando-tela--erro">
        <EstadoErro mensagem="Não foi possível abrir esta tela. Verifique a conexão." onTentarNovamente={() => window.location.reload()} />
      </div>
    );
  }
}

export default function CarregandoTela({ children }) {
  return (
    <ErroDeCarga>
      <Suspense fallback={<div className="carregando-tela"><Esqueleto tipo="painel" mensagem="Carregando tela..." /></div>}>
        {children}
      </Suspense>
    </ErroDeCarga>
  );
}
