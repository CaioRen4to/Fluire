import api from './api';

export async function enviarMensagemConsultor(dados, signal) {
  const { data } = await api.post('/consultor/mensagens', dados, { timeout: 60000, signal });
  return data;
}

export async function confirmarAlunosConsultor(dados, signal) {
  const { data } = await api.post('/consultor/confirmacoes', dados, { signal });
  return data;
}

export async function transcreverAudioConsultor(dados, signal) {
  const { data } = await api.post('/consultor/transcrever', dados, { timeout: 30000, signal });
  return data;
}
