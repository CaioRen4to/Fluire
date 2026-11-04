export const HISTORICO_PADRAO = {
  doenca_cardiaca: false,
  has: false,
  diabetes: false,
  doenca_neurologica: false,
  qual_neurologica: '',
  outra: '',
};

/**
 * Normaliza um bloco de histórico (Familiar ou Pessoal) da Ficha de Avaliação.
 */
export function normalizarHistoricoFicha(valor) {
  const base = valor && typeof valor === 'object' ? valor : {};
  return {
    doenca_cardiaca: Boolean(base.doenca_cardiaca),
    has: Boolean(base.has),
    diabetes: Boolean(base.diabetes),
    doenca_neurologica: Boolean(base.doenca_neurologica),
    qual_neurologica: String(base.qual_neurologica || '').trim(),
    outra: String(base.outra || '').trim(),
  };
}

/**
 * Monta o estado inicial do formulário da Ficha de Avaliação a partir de uma avaliação existente ou padrão.
 */
export function criarEstadoInicialFicha(avaliacao = null, dataPadrao = '') {
  const hf = normalizarHistoricoFicha(avaliacao?.historico_familiar);
  const hp = normalizarHistoricoFicha(avaliacao?.historico_pessoal);

  return {
    data_avaliacao: avaliacao?.data_avaliacao || dataPadrao,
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
    historico_familiar: hf,
    historico_pessoal: hp,
    cirurgia_recente: avaliacao?.cirurgia_recente || '',
    fisioterapia: avaliacao?.fisioterapia || '',
    exame_fisico: avaliacao?.exame_fisico || '',
    svv: avaliacao?.svv || '',
    data_foto_depois: avaliacao?.data_foto_depois || dataPadrao,
  };
}

/**
 * Comprime uma imagem selecionada (File/Blob) no cliente usando <canvas>
 * para JPEG <= 1600px (~82% de qualidade), garantindo envio rápido ao Apps Script / Drive.
 */
export function comprimirImagemParaBase64(arquivo, maxDimensao = 1600, qualidade = 0.82) {
  return new Promise((resolve, reject) => {
    if (!arquivo) {
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo de imagem selecionado.'));
    reader.onload = (ev) => {
      const dataUrlOriginal = ev.target?.result;
      if (typeof dataUrlOriginal !== 'string') {
        reject(new Error('Formato de imagem inválido.'));
        return;
      }

      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(dataUrlOriginal);
        return;
      }

      const img = new Image();
      img.onerror = () => resolve(dataUrlOriginal);
      img.onload = () => {
        try {
          let { width, height } = img;
          if (!width || !height) {
            resolve(dataUrlOriginal);
            return;
          }
          if (width > maxDimensao || height > maxDimensao) {
            if (width >= height) {
              height = Math.round((height * maxDimensao) / width);
              width = maxDimensao;
            } else {
              width = Math.round((width * maxDimensao) / height);
              height = maxDimensao;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext?.('2d');
          if (!ctx) {
            resolve(dataUrlOriginal);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const comprimida = canvas.toDataURL('image/jpeg', qualidade);
          resolve(comprimida || dataUrlOriginal);
        } catch {
          resolve(dataUrlOriginal);
        }
      };
      img.src = dataUrlOriginal;
    };
    reader.readAsDataURL(arquivo);
  });
}
