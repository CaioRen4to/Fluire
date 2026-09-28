import * as alunosService from './alunosService';
import * as aulasService from './aulasService';
import * as usuariosService from './usuariosService';
import { montarRegistros } from './historicoRegistros.js';

export async function listarAtividades(limite = 50) {
  const [alunos, aulas, mapaUsuarios] = await Promise.all([
    alunosService.listar(),
    aulasService.listar(),
    carregarUsuarios(),
  ]);

  return montarRegistros(alunos, aulas, mapaUsuarios, limite);
}

async function carregarUsuarios() {
  try {
    const usuarios = await usuariosService.listar();
    const mapa = {};
    for (const u of usuarios) {
      const id = parseInt(u.id, 10);
      if (!isNaN(id) && u.nome) mapa[id] = u.nome;
    }
    return mapa;
  } catch {
    return {};
  }
}

export function formatarData(data) {
  if (!data) return '—';
  const d = data instanceof Date ? data : new Date(data);
  if (isNaN(d.getTime())) return '—';
  const dia = String(d.getDate()).padStart(2, '0');
  const mes = String(d.getMonth() + 1).padStart(2, '0');
  const ano = d.getFullYear();
  const hora = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${ano} às ${hora}:${min}`;
}
