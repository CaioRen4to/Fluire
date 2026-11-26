import * as alunosService from './alunosService';
import * as aulasService from './aulasService';
import * as frequenciaService from './frequenciaService';
import * as aulaAlunoService from './aulaAlunoService';
import * as usuariosService from './usuariosService';
import * as financeiroService from './financeiroService';
import { dataCivil } from '../utils/dashboardDiario.js';

export async function buscarPainelDiario(hoje, opcoes = {}) {
  const { incluirFinanceiro = true } = opcoes;
  const mes = hoje.slice(0, 7);
  const nomes = ['aulas', 'vinculos', 'frequencias', 'alunos', 'professores', 'financeiro', 'mensalidades'];
  const resultados = await Promise.allSettled([
    aulasService.listar(), aulaAlunoService.listar(), frequenciaService.listar(),
    alunosService.listar(), usuariosService.listar(),
    incluirFinanceiro ? financeiroService.buscarResumo(mes) : Promise.resolve(null),
    incluirFinanceiro ? financeiroService.listarMensalidades({ inicio: mes, meses: 1 }) : Promise.resolve(null),
  ]);
  const dados = Object.fromEntries(resultados.map((resultado, i) => [nomes[i], resultado.status === 'fulfilled' ? resultado.value : null]));
  dados.financeiro = Array.isArray(dados.financeiro?.meses)
    ? dados.financeiro.meses.find((item) => dataCivil(item.mes).slice(0, 7) === mes) || null : null;
  dados.mensalidades = Array.isArray(dados.mensalidades?.mensalidades) ? dados.mensalidades.mensalidades : null;
  return { ...dados, referencia: hoje };
}
