export function montarRegistros(alunos = [], aulas = [], mapaUsuarios = {}, limite = 50, auditoria = []) {
  const registros = [];

  function adicionar(entidade, titulo, subtitulo, createdAt, createdBy, updatedAt, updatedBy) {
    const dataCriacao = parseData(createdAt);
    const dataAtualizacao = parseData(updatedAt);
    const criadoPor = nomeUsuario(createdBy, mapaUsuarios);

    if (dataCriacao || createdBy != null) {
      registros.push({ entidade, acao: 'criacao', titulo, subtitulo, criadoPor, dataCriacao });
    }

    // O banco também inicializa updated_at no INSERT. Isso não é uma edição.
    // updated_by é preenchido no UPDATE e identifica inclusive edições no mesmo instante.
    const houveAtualizacao = updatedBy != null
      || (dataCriacao && dataAtualizacao && dataAtualizacao > dataCriacao);

    if (houveAtualizacao) {
      registros.push({
        entidade,
        acao: 'atualizacao',
        titulo,
        subtitulo,
        criadoPor,
        atualizadoPor: nomeUsuario(updatedBy, mapaUsuarios),
        dataCriacao,
        dataAtualizacao,
      });
    }
  }

  for (const aluno of (alunos || [])) {
    adicionar('aluno', aluno.nome, aluno.email || aluno.telefone || '',
      aluno.created_at, aluno.created_by, aluno.updated_at, aluno.updated_by);
  }

  for (const aula of (aulas || [])) {
    adicionar('aula', aula.nome, `${aula.horarioInicio} - ${aula.horarioFim}`,
      aula.createdAt, aula.createdBy, aula.updatedAt, aula.updatedBy);
  }

  for (const a of (auditoria || [])) {
    if (a && a.acao === 'exclusao') {
      const dataExclusao = parseData(a.criado_em);
      registros.push({
        entidade: a.entidade || 'aluno',
        acao: 'exclusao',
        titulo: a.titulo,
        subtitulo: a.subtitulo || '',
        deletadoPor: a.usuario_nome || nomeUsuario(a.usuario_id, mapaUsuarios),
        dataExclusao,
      });
    }
  }

  const dataReferencia = (registro) => {
    if (registro.acao === 'criacao') return registro.dataCriacao;
    if (registro.acao === 'exclusao') return registro.dataExclusao;
    return registro.dataAtualizacao;
  };

  registros.sort((a, b) => (dataReferencia(b)?.getTime() ?? 0) - (dataReferencia(a)?.getTime() ?? 0));
  return registros.slice(0, limite);
}

function nomeUsuario(id, mapa) {
  return (id == null ? null : mapa[id]) || 'Não informado';
}

function parseData(value) {
  if (!value) return null;
  const data = new Date(value);
  return Number.isNaN(data.getTime()) ? null : data;
}
