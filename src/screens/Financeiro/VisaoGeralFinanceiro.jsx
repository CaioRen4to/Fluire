import { Component, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calcularComposicaoEntradas,
  calcularKpisResumo,
  calcularRankingSaidasRealizadas,
  formatarCentavos,
  formatarDataCivil,
  formatarMoeda,
  montarSerieFluxoCaixa,
} from '../../utils/financeiro';

const CORES_ENTRADAS = ['var(--color-finance-ok)', '#eca31d'];

class CardErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { temErro: false };
  }

  static getDerivedStateFromError() {
    return { temErro: true };
  }

  render() {
    if (this.state.temErro) {
      return (
        <div className="fin-ov-estado fin-ov-estado--erro" role="alert">
          <span aria-hidden="true" className="material-icons-outlined">error_outline</span>
          <p>{this.props.mensagemErro || 'Não foi possível exibir este gráfico.'}</p>
          <button
            type="button"
            className="fin-ov-retry-btn"
            onClick={() => {
              this.setState({ temErro: false });
              if (this.props.onRetry) this.props.onRetry();
            }}
          >
            <span aria-hidden="true" className="material-icons-outlined">refresh</span>
            Tentar novamente
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function EstadoCardCarregando({ mensagem = 'Carregando dados...' }) {
  return (
    <div className="fin-ov-estado" role="status" aria-live="polite">
      <div className="estado-spinner estado-spinner--sm" />
      <p>{mensagem}</p>
    </div>
  );
}

function EstadoCardErro({ mensagem, onRetry }) {
  return (
    <div className="fin-ov-estado fin-ov-estado--erro" role="alert">
      <span aria-hidden="true" className="material-icons-outlined">error_outline</span>
      <p>{mensagem || 'Não foi possível carregar os dados desta seção.'}</p>
      {onRetry && (
        <button type="button" className="fin-ov-retry-btn" onClick={onRetry}>
          <span aria-hidden="true" className="material-icons-outlined">refresh</span>
          Tentar novamente
        </button>
      )}
    </div>
  );
}

function EstadoCardVazio({ mensagem = 'Sem movimentações neste período', detalhe }) {
  return (
    <div className="fin-ov-estado fin-ov-estado--vazio" role="status">
      <span aria-hidden="true" className="material-icons-outlined">insights</span>
      <p><strong>{mensagem}</strong></p>
      {detalhe && <small>{detalhe}</small>}
    </div>
  );
}

function formatarEixoCurto(valor, compacto = false) {
  const numero = Number(valor) || 0;
  const abs = Math.abs(numero);
  const sinal = numero < 0 ? '-' : '';
  const prefixo = compacto ? '' : 'R$ ';
  if (abs >= 1000) {
    return `${sinal}${prefixo}${(abs / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k`;
  }
  return `${sinal}${prefixo}${abs.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
}

function useLarguraJanela() {
  const [largura, setLargura] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1200));

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const aoRedimensionar = () => setLargura(window.innerWidth);
    window.addEventListener('resize', aoRedimensionar, { passive: true });
    return () => window.removeEventListener('resize', aoRedimensionar);
  }, []);

  return largura;
}

function TooltipFluxoCaixa({ active, payload }) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;
  const dadosMes = payload[0]?.payload;
  if (!dadosMes) return null;

  return (
    <div className="fin-ov-tooltip" role="status">
      <div className="fin-ov-tooltip__header">
        <strong>{dadosMes.mesRotulo}</strong>
        <span className={`fin-ov-natureza fin-ov-natureza--${dadosMes.natureza}`}>
          {dadosMes.naturezaLabel}
        </span>
      </div>
      <dl className="fin-ov-tooltip__lista">
        <div>
          <dt>Entradas realizadas</dt>
          <dd className="financeiro-valor--entrada">{formatarCentavos(dadosMes.entradasRealizadasCentavos)}</dd>
        </div>
        <div>
          <dt>Entradas previstas</dt>
          <dd className="financeiro-valor--entrada">{formatarCentavos(dadosMes.entradasPrevistasCentavos)}</dd>
        </div>
        <div>
          <dt>Saídas realizadas</dt>
          <dd className="financeiro-valor--saida">{formatarCentavos(dadosMes.saidasRealizadasCentavos)}</dd>
        </div>
        <div>
          <dt>Saídas previstas</dt>
          <dd className="financeiro-valor--saida">{formatarCentavos(dadosMes.saidasPrevistasCentavos)}</dd>
        </div>
        <div className="fin-ov-tooltip__divisor">
          <dt>Saldo realizado</dt>
          <dd>{formatarCentavos(dadosMes.saldoRealizadoCentavos)}</dd>
        </div>
        <div>
          <dt>Saldo projetado</dt>
          <dd><strong>{formatarCentavos(dadosMes.saldoProjetadoCentavos)}</strong></dd>
        </div>
      </dl>
    </div>
  );
}

function TooltipDonutEntradas({ active, payload }) {
  if (!active || !Array.isArray(payload) || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="fin-ov-tooltip" role="status">
      <strong>{item.nome}</strong>
      <p className="fin-ov-tooltip__valor">{item.valorTexto} ({item.percentual}%)</p>
    </div>
  );
}

export default function VisaoGeralFinanceiro({
  resumo,
  resumoMeta,
  estadoResumo,
  erroResumo,
  onTentarNovamenteResumo,
  lancamentos,
  estadoLancamentos,
  erroLancamentos,
  onTentarNovamenteLancamentos,
  onNavegarAba,
}) {
  const [exibirTabelaFluxo, setExibirTabelaFluxo] = useState(false);
  const larguraJanela = useLarguraJanela();
  const isMobile = larguraJanela < 600;
  const isCompacto = larguraJanela < 400;

  const kpis = useMemo(
    () => calcularKpisResumo(resumo, resumoMeta),
    [resumo, resumoMeta],
  );

  const serieFluxo = useMemo(
    () => montarSerieFluxoCaixa(resumo),
    [resumo],
  );

  const composicaoEntradas = useMemo(
    () => calcularComposicaoEntradas(resumo),
    [resumo],
  );

  const rankingSaidas = useMemo(
    () => calcularRankingSaidasRealizadas(lancamentos),
    [lancamentos],
  );

  const resumoCarregando = estadoResumo === 'carregando';
  const resumoComErro = estadoResumo === 'erro';
  const lancamentosCarregando = estadoLancamentos === 'carregando';
  const lancamentosComErro = estadoLancamentos === 'erro';

  const cartoesKpi = [
    {
      id: 'entradas-realizadas',
      titulo: 'Entradas realizadas',
      valor: kpis.entradasRealizadasTexto,
      icone: 'south_west',
      tom: 'entrada',
      detalhe: 'Recebido no caixa no período',
      variacao: kpis.variacoes?.entradas_realizadas ?? null,
    },
    {
      id: 'saidas-realizadas',
      titulo: 'Saídas realizadas',
      valor: kpis.saidasRealizadasTexto,
      icone: 'north_east',
      tom: 'saida',
      detalhe: 'Despesas pagas no período',
      variacao: kpis.variacoes?.saidas_realizadas ?? null,
    },
    {
      id: 'saldo-realizado',
      titulo: 'Saldo realizado',
      valor: kpis.saldoRealizadoTexto,
      icone: 'account_balance_wallet',
      tom: kpis.saldoRealizadoCentavos < 0 ? 'negativo' : 'neutro',
      detalhe: 'Entradas menos saídas realizadas',
      variacao: kpis.variacoes?.saldo_realizado ?? null,
    },
    {
      id: 'saldo-projetado',
      titulo: 'Saldo projetado',
      valor: kpis.saldoProjetadoTexto,
      icone: 'trending_up',
      tom: kpis.saldoProjetadoCentavos < 0 ? 'negativo' : 'destaque',
      detalhe: 'Realizado somado ao previsto',
      variacao: kpis.variacoes?.saldo_projetado ?? null,
    },
    {
      id: 'mensalidades-aberto',
      titulo: 'Mensalidades em aberto',
      valor: kpis.mensalidadesEmAbertoTexto,
      icone: 'request_quote',
      tom: kpis.mensalidadesEmAbertoCentavos > 0 ? 'alerta' : 'neutro',
      detalhe: 'A receber nos 4 meses',
      variacao: kpis.variacoes?.mensalidades_em_aberto ?? null,
      acaoAba: 'mensalidades',
      acaoTexto: 'Ver mensalidades',
    },
  ];

  return (
    <div className="fin-ov">
      {/* A. KPI Summary Row */}
      <section aria-label="Indicadores principais do período" className="fin-ov-kpis-section">
        {resumoCarregando ? (
          <div className="fin-ov-kpis-grid" aria-busy="true">
            {Array.from({ length: 5 }, (_, idx) => (
              <div key={idx} className="fin-ov-kpi-card fin-ov-kpi-card--skeleton">
                <div className="skeleton skeleton-text" style={{ width: '55%' }} />
                <div className="skeleton" style={{ height: '28px', width: '75%', marginTop: '8px' }} />
                <div className="skeleton skeleton-text" style={{ width: '65%', marginTop: '8px' }} />
              </div>
            ))}
          </div>
        ) : resumoComErro ? (
          <div className="fin-ov-card">
            <EstadoCardErro mensagem={erroResumo} onRetry={onTentarNovamenteResumo} />
          </div>
        ) : (
          <div className="fin-ov-kpis-grid">
            {cartoesKpi.map((kpi) => (
              <article key={kpi.id} className={`fin-ov-kpi-card fin-ov-kpi-card--${kpi.tom}`}>
                <header className="fin-ov-kpi-card__topo">
                  <span className="fin-ov-kpi-card__titulo">{kpi.titulo}</span>
                  <span aria-hidden="true" className="material-icons-outlined fin-ov-kpi-card__icone">
                    {kpi.icone}
                  </span>
                </header>
                <strong className="fin-ov-kpi-card__valor">{kpi.valor}</strong>
                <footer className="fin-ov-kpi-card__rodape">
                  <span>{kpi.detalhe}</span>
                  {kpi.variacao != null && (
                    <span className="fin-ov-kpi-card__variacao">
                      {Number(kpi.variacao) > 0 ? `+${kpi.variacao}%` : `${kpi.variacao}%`} vs. período anterior
                    </span>
                  )}
                  {kpi.acaoAba && onNavegarAba && (
                    <button
                      type="button"
                      className="fin-ov-link-aba"
                      onClick={() => onNavegarAba(kpi.acaoAba)}
                    >
                      {kpi.acaoTexto}
                      <span aria-hidden="true" className="material-icons-outlined">arrow_forward</span>
                    </button>
                  )}
                </footer>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* B, C, D. Charts Grid */}
      <div className="fin-ov-charts-grid">
        {/* B. Cash-flow Chart (Entradas e Saídas lado a lado + linha de Saldo) */}
        <article className="fin-ov-card fin-ov-card--fluxo" aria-labelledby="titulo-grafico-fluxo">
          <header className="fin-ov-card__header">
            <div>
              <span className="financeiro-section-heading__eyebrow">Evolução mensal</span>
              <h3 id="titulo-grafico-fluxo">Fluxo de caixa: realizado vs. projetado</h3>
              <p>Barras sólidas indicam valores já realizados; barras hachuradas indicam valores previstos.</p>
            </div>
            {!resumoCarregando && !resumoComErro && serieFluxo.length > 0 && (
              <button
                type="button"
                className="fin-ov-toggle-btn"
                aria-expanded={exibirTabelaFluxo}
                onClick={() => setExibirTabelaFluxo((atual) => !atual)}
              >
                <span aria-hidden="true" className="material-icons-outlined">
                  {exibirTabelaFluxo ? 'bar_chart' : 'table_chart'}
                </span>
                {exibirTabelaFluxo ? 'Ver gráfico' : 'Ver em tabela'}
              </button>
            )}
          </header>

          <CardErrorBoundary
            mensagemErro="Não foi possível renderizar o gráfico de fluxo de caixa."
            onRetry={onTentarNovamenteResumo}
          >
            {resumoCarregando ? (
              <EstadoCardCarregando mensagem="Carregando fluxo de caixa..." />
            ) : resumoComErro ? (
              <EstadoCardErro mensagem={erroResumo} onRetry={onTentarNovamenteResumo} />
            ) : serieFluxo.length === 0 || kpis.semMovimentacoes ? (
              <EstadoCardVazio
                mensagem="Sem movimentações neste período"
                detalhe="Não há entradas ou saídas realizadas nem previstas nos quatro meses selecionados."
              />
            ) : (
              <>
                <div className="fin-ov-legenda" aria-label="Legenda do gráfico de fluxo de caixa">
                  <span className="fin-ov-legenda__item">
                    <i className="fin-ov-swatch fin-ov-swatch--entrada-solida" aria-hidden="true" />
                    Entradas realizadas
                  </span>
                  <span className="fin-ov-legenda__item">
                    <i className="fin-ov-swatch fin-ov-swatch--entrada-hachurada" aria-hidden="true" />
                    Entradas previstas
                  </span>
                  <span className="fin-ov-legenda__item">
                    <i className="fin-ov-swatch fin-ov-swatch--saida-solida" aria-hidden="true" />
                    Saídas realizadas
                  </span>
                  <span className="fin-ov-legenda__item">
                    <i className="fin-ov-swatch fin-ov-swatch--saida-hachurada" aria-hidden="true" />
                    Saídas previstas
                  </span>
                  <span className="fin-ov-legenda__item">
                    <i className="fin-ov-swatch fin-ov-swatch--linha-saldo" aria-hidden="true" />
                    Saldo líquido projetado
                  </span>
                </div>

                {!exibirTabelaFluxo ? (
                  <div
                    className="fin-ov-chart-container"
                    role="img"
                    aria-label={`Gráfico de fluxo de caixa de ${serieFluxo[0]?.mesRotulo || ''} a ${serieFluxo[serieFluxo.length - 1]?.mesRotulo || ''}. Total de entradas realizadas: ${kpis.entradasRealizadasTexto}. Total de saídas realizadas: ${kpis.saidasRealizadasTexto}. Saldo projetado: ${kpis.saldoProjetadoTexto}.`}
                  >
                    <ResponsiveContainer width="100%" height={isMobile ? 255 : 300}>
                      <ComposedChart
                        data={serieFluxo}
                        margin={{
                          top: 18,
                          right: isMobile ? 10 : 18,
                          left: isMobile ? -4 : 4,
                          bottom: 10,
                        }}
                        barGap={isMobile ? 3 : 6}
                        barCategoryGap={isMobile ? '16%' : '22%'}
                      >
                        <defs>
                          <pattern
                            id="padrao-entrada-prevista"
                            width="8"
                            height="8"
                            patternUnits="userSpaceOnUse"
                            patternTransform="rotate(45)"
                          >
                            <rect width="8" height="8" fill="rgba(47, 114, 91, 0.16)" />
                            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--color-finance-ok)" strokeWidth="3" strokeOpacity="0.65" />
                          </pattern>
                          <pattern
                            id="padrao-saida-prevista"
                            width="8"
                            height="8"
                            patternUnits="userSpaceOnUse"
                            patternTransform="rotate(45)"
                          >
                            <rect width="8" height="8" fill="rgba(157, 48, 48, 0.14)" />
                            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--color-finance-overdue)" strokeWidth="3" strokeOpacity="0.65" />
                          </pattern>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(119, 101, 64, 0.16)" vertical={false} />
                        <XAxis
                          dataKey="mesCurto"
                          interval={0}
                          tickMargin={6}
                          padding={{ left: isMobile ? 8 : 16, right: isMobile ? 8 : 16 }}
                          tick={{ fill: 'var(--color-text-secondary)', fontSize: isMobile ? 11 : 12, fontWeight: 600 }}
                          axisLine={{ stroke: 'rgba(119, 101, 64, 0.24)' }}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={(valor) => formatarEixoCurto(valor, isCompacto)}
                          tickMargin={4}
                          tick={{ fill: 'var(--color-text-secondary)', fontSize: isMobile ? 10 : 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={isCompacto ? 44 : isMobile ? 56 : 70}
                        />
                        <ReferenceLine y={0} stroke="rgba(119, 101, 64, 0.35)" />
                        <Tooltip content={<TooltipFluxoCaixa />} />
                        <Bar
                          dataKey="entradasRealizadas"
                          name="Entradas realizadas"
                          stackId="entradas"
                          fill="var(--color-finance-ok)"
                          radius={[0, 0, 4, 4]}
                          maxBarSize={isMobile ? 22 : 34}
                        />
                        <Bar
                          dataKey="entradasPrevistas"
                          name="Entradas previstas"
                          stackId="entradas"
                          fill="url(#padrao-entrada-prevista)"
                          stroke="var(--color-finance-ok)"
                          strokeDasharray="3 2"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={isMobile ? 22 : 34}
                        />
                        <Bar
                          dataKey="saidasRealizadas"
                          name="Saídas realizadas"
                          stackId="saidas"
                          fill="var(--color-finance-overdue)"
                          radius={[0, 0, 4, 4]}
                          maxBarSize={isMobile ? 22 : 34}
                        />
                        <Bar
                          dataKey="saidasPrevistas"
                          name="Saídas previstas"
                          stackId="saidas"
                          fill="url(#padrao-saida-prevista)"
                          stroke="var(--color-finance-overdue)"
                          strokeDasharray="3 2"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={isMobile ? 22 : 34}
                        />
                        <Line
                          type="monotone"
                          dataKey="saldoProjetado"
                          name="Saldo projetado"
                          stroke="#eca31d"
                          strokeWidth={isMobile ? 2.5 : 3}
                          dot={{ r: isMobile ? 4 : 5, fill: '#eca31d', stroke: 'var(--color-card)', strokeWidth: 2 }}
                          activeDot={{ r: isMobile ? 6 : 7 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="fin-ov-tabela-acessivel-wrap">
                    <table className="fin-ov-tabela-acessivel">
                      <caption>Dados mensais do fluxo de caixa (realizado e projetado)</caption>
                      <thead>
                        <tr>
                          <th>Mês</th>
                          <th>Status</th>
                          <th>Entradas (Real. / Prev.)</th>
                          <th>Saídas (Real. / Prev.)</th>
                          <th>Saldo realizado</th>
                          <th>Saldo projetado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {serieFluxo.map((linha) => (
                          <tr key={linha.mes}>
                            <td><strong>{linha.mesRotulo}</strong></td>
                            <td>
                              <span className={`fin-ov-natureza fin-ov-natureza--${linha.natureza}`}>
                                {linha.naturezaLabel}
                              </span>
                            </td>
                            <td>
                              {formatarCentavos(linha.entradasRealizadasCentavos)} / {formatarCentavos(linha.entradasPrevistasCentavos)}
                            </td>
                            <td>
                              {formatarCentavos(linha.saidasRealizadasCentavos)} / {formatarCentavos(linha.saidasPrevistasCentavos)}
                            </td>
                            <td>{formatarCentavos(linha.saldoRealizadoCentavos)}</td>
                            <td><strong>{formatarCentavos(linha.saldoProjetadoCentavos)}</strong></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="fin-ov-meses-tags" aria-label="Classificação dos meses do período">
                  {serieFluxo.map((item) => (
                    <div key={item.mes} className="fin-ov-mes-tag">
                      <span>{item.mesCurto}</span>
                      <small className={`fin-ov-natureza fin-ov-natureza--${item.natureza}`}>
                        {item.naturezaLabel}
                      </small>
                    </div>
                  ))}
                </div>
              </>
            )}
          </CardErrorBoundary>
        </article>

        {/* C. Income Breakdown (Donut Chart) */}
        <article className="fin-ov-card" aria-labelledby="titulo-grafico-entradas">
          <header className="fin-ov-card__header">
            <div>
              <span className="financeiro-section-heading__eyebrow">Receitas por origem</span>
              <h3 id="titulo-grafico-entradas">Composição das entradas realizadas</h3>
              <p>Divisão entre mensalidades recebidas e lançamentos avulsos realizados.</p>
            </div>
          </header>

          <CardErrorBoundary
            mensagemErro="Não foi possível renderizar a composição de entradas."
            onRetry={onTentarNovamenteResumo}
          >
            {resumoCarregando ? (
              <EstadoCardCarregando mensagem="Calculando origem das entradas..." />
            ) : resumoComErro ? (
              <EstadoCardErro mensagem={erroResumo} onRetry={onTentarNovamenteResumo} />
            ) : composicaoEntradas.vazio ? (
              <EstadoCardVazio
                mensagem="Sem movimentações neste período"
                detalhe="Nenhuma entrada realizada foi registrada nos meses selecionados."
              />
            ) : (
              <div className="fin-ov-donut-layout">
                <div
                  className="fin-ov-donut-wrap"
                  role="img"
                  aria-label={`Gráfico de rosca de entradas realizadas. Total: ${composicaoEntradas.totalTexto}. ${composicaoEntradas.itens.map((i) => `${i.nome}: ${i.valorTexto} (${i.percentual}%)`).join('. ')}.`}
                >
                  <ResponsiveContainer width="100%" height={isMobile ? 210 : 228}>
                    <PieChart margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                      <Pie
                        data={composicaoEntradas.itens}
                        dataKey="valor"
                        nameKey="nome"
                        cx="50%"
                        cy="50%"
                        innerRadius={isMobile ? 58 : 66}
                        outerRadius={isMobile ? 80 : 92}
                        paddingAngle={3}
                        stroke="var(--color-card)"
                        strokeWidth={2}
                      >
                        {composicaoEntradas.itens.map((item, indice) => (
                          <Cell key={item.id} fill={CORES_ENTRADAS[indice % CORES_ENTRADAS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<TooltipDonutEntradas />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="fin-ov-donut-centro" aria-hidden="true">
                    <span>Total recebido</span>
                    <strong>{composicaoEntradas.totalTexto}</strong>
                  </div>
                </div>

                <ul className="fin-ov-donut-lista" aria-label="Detalhamento das entradas realizadas por origem">
                  {composicaoEntradas.itens.map((item, indice) => (
                    <li key={item.id} className="fin-ov-donut-item">
                      <div className="fin-ov-donut-item__rotulo">
                        <span
                          className="fin-ov-donut-item__cor"
                          style={{ backgroundColor: CORES_ENTRADAS[indice % CORES_ENTRADAS.length] }}
                          aria-hidden="true"
                        />
                        <span>{item.nome}</span>
                      </div>
                      <div className="fin-ov-donut-item__valores">
                        <strong>{item.valorTexto}</strong>
                        <small>{item.percentual}%</small>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardErrorBoundary>
        </article>

        {/* D. Expense Breakdown (Ranked list of realized Saídas) */}
        <article className="fin-ov-card" aria-labelledby="titulo-ranking-saidas">
          <header className="fin-ov-card__header">
            <div>
              <span className="financeiro-section-heading__eyebrow">Despesas pagas</span>
              <h3 id="titulo-ranking-saidas">Saídas realizadas no período</h3>
              <p>Lista classificada por maior valor (a API agrupa saídas avulsas por descrição).</p>
            </div>
            {onNavegarAba && (
              <button
                type="button"
                className="fin-ov-link-aba"
                onClick={() => onNavegarAba('lancamentos')}
              >
                Ver lançamentos
                <span aria-hidden="true" className="material-icons-outlined">arrow_forward</span>
              </button>
            )}
          </header>

          <CardErrorBoundary
            mensagemErro="Não foi possível exibir o detalhamento de saídas."
            onRetry={onTentarNovamenteLancamentos}
          >
            {lancamentosCarregando ? (
              <EstadoCardCarregando mensagem="Carregando saídas realizadas..." />
            ) : lancamentosComErro ? (
              <EstadoCardErro mensagem={erroLancamentos} onRetry={onTentarNovamenteLancamentos} />
            ) : rankingSaidas.vazio ? (
              <EstadoCardVazio
                mensagem="Sem movimentações neste período"
                detalhe="Nenhuma saída foi marcada como realizada nos meses selecionados."
              />
            ) : (
              <div className="fin-ov-ranking-wrap">
                <div className="fin-ov-ranking-total">
                  <span>Total de saídas realizadas</span>
                  <strong className="financeiro-valor--saida">{rankingSaidas.totalTexto}</strong>
                </div>
                <ol className="fin-ov-ranking" aria-label="Ranking de saídas realizadas por valor">
                  {rankingSaidas.itens.slice(0, 6).map((item, indice) => (
                    <li key={item.id} className="fin-ov-ranking__item">
                      <div className="fin-ov-ranking__topo">
                        <div className="fin-ov-ranking__nome">
                          <span className="fin-ov-ranking__posicao">{indice + 1}º</span>
                          <div>
                            <strong>{item.descricao}</strong>
                            <small>
                              {item.quantidade === 1
                                ? `Realizado em ${formatarDataCivil(item.ultimaData)}`
                                : `${item.quantidade} lançamentos · último em ${formatarDataCivil(item.ultimaData)}`}
                            </small>
                          </div>
                        </div>
                        <div className="fin-ov-ranking__valor">
                          <strong className="financeiro-valor--saida">{item.valorTexto}</strong>
                          <small>{item.percentual}% do total</small>
                        </div>
                      </div>
                      <div
                        className="fin-ov-barra"
                        role="progressbar"
                        aria-label={`Participação de ${item.descricao} nas saídas realizadas`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={item.percentual}
                      >
                        <span
                          className="fin-ov-barra__preenchimento fin-ov-barra__preenchimento--saida"
                          style={{ transform: `scaleX(${Math.max(item.percentual, 4) / 100})` }}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </CardErrorBoundary>
        </article>
      </div>

      {/* E. Projection vs. Realized per month */}
      <section className="fin-ov-card" aria-labelledby="titulo-comparativo-projecao">
        <header className="fin-ov-card__header">
          <div>
            <span className="financeiro-section-heading__eyebrow">Acompanhamento de metas</span>
            <h3 id="titulo-comparativo-projecao">Comparativo: realizado vs. projetado por mês</h3>
            <p>Acompanhe quanto do valor esperado para cada mês já entrou ou saiu do caixa.</p>
          </div>
        </header>

        <CardErrorBoundary
          mensagemErro="Não foi possível exibir o comparativo mensal."
          onRetry={onTentarNovamenteResumo}
        >
          {resumoCarregando ? (
            <EstadoCardCarregando mensagem="Carregando comparativo mensal..." />
          ) : resumoComErro ? (
            <EstadoCardErro mensagem={erroResumo} onRetry={onTentarNovamenteResumo} />
          ) : serieFluxo.length === 0 || kpis.semMovimentacoes ? (
            <EstadoCardVazio
              mensagem="Sem movimentações neste período"
              detalhe="Quando houver cobranças ou lançamentos previstos/realizados, a comparação aparecerá aqui."
            />
          ) : (
            <div className="fin-ov-comparativo-grid">
              {serieFluxo.map((item) => (
                <article key={item.mes} className="fin-ov-comparativo-item">
                  <header className="fin-ov-comparativo-item__header">
                    <h4>{item.mesRotulo}</h4>
                    <span className={`fin-ov-natureza fin-ov-natureza--${item.natureza}`}>
                      {item.naturezaLabel}
                    </span>
                  </header>

                  <div className="fin-ov-comparativo-metrica">
                    <div className="fin-ov-comparativo-metrica__topo">
                      <span>Entradas (Realizado / Total esperado)</span>
                      <strong>
                        {formatarCentavos(item.entradasRealizadasCentavos)} de {formatarCentavos(item.entradasTotaisCentavos)} ({item.percentualEntradasRealizadas}%)
                      </strong>
                    </div>
                    <div
                      className="fin-ov-barra"
                      role="progressbar"
                      aria-label={`Entradas realizadas em ${item.mesRotulo}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={item.percentualEntradasRealizadas}
                    >
                      <span
                        className="fin-ov-barra__preenchimento fin-ov-barra__preenchimento--entrada"
                        style={{ transform: `scaleX(${item.percentualEntradasRealizadas / 100})` }}
                      />
                    </div>
                  </div>

                  <div className="fin-ov-comparativo-metrica">
                    <div className="fin-ov-comparativo-metrica__topo">
                      <span>Saídas (Realizado / Total esperado)</span>
                      <strong>
                        {formatarCentavos(item.saidasRealizadasCentavos)} de {formatarCentavos(item.saidasTotaisCentavos)} ({item.percentualSaidasRealizadas}%)
                      </strong>
                    </div>
                    <div
                      className="fin-ov-barra"
                      role="progressbar"
                      aria-label={`Saídas realizadas em ${item.mesRotulo}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={item.percentualSaidasRealizadas}
                    >
                      <span
                        className="fin-ov-barra__preenchimento fin-ov-barra__preenchimento--saida"
                        style={{ transform: `scaleX(${item.percentualSaidasRealizadas / 100})` }}
                      />
                    </div>
                  </div>

                  <dl className="fin-ov-comparativo-saldos">
                    <div>
                      <dt>Saldo realizado</dt>
                      <dd>{formatarMoeda(item.saldoRealizado)}</dd>
                    </div>
                    <div>
                      <dt>Saldo projetado</dt>
                      <dd><strong>{formatarMoeda(item.saldoProjetado)}</strong></dd>
                    </div>
                    <div>
                      <dt>Diferença a realizar</dt>
                      <dd className={item.diferencaSaldoCentavos < 0 ? 'financeiro-valor--saida' : 'financeiro-valor--entrada'}>
                        {item.diferencaSaldoCentavos > 0 ? '+' : ''}{formatarCentavos(item.diferencaSaldoCentavos)}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </CardErrorBoundary>
      </section>
    </div>
  );
}
