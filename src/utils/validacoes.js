export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const DIGITOS_TELEFONE = 11;

export function apenasDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '');
}

export function emailValido(email) {
  const limpo = String(email ?? '').trim();
  if (!limpo) return true;
  return limpo.length <= 254 && EMAIL_REGEX.test(limpo);
}

export function telefoneValido(telefone) {
  const limpo = String(telefone ?? '').trim();
  if (!limpo) return true;
  const digitos = apenasDigitos(limpo);
  return digitos.length === DIGITOS_TELEFONE && !/[a-zA-Z]/.test(limpo);
}

export function validarEmail(email) {
  return emailValido(email) ? '' : 'Informe um e-mail válido.';
}

export function validarTelefone(telefone) {
  return telefoneValido(telefone)
    ? ''
    : 'Informe um telefone válido com 11 dígitos (DDD + número).';
}

export function validarContatoAluno({ email = '', telefone = '' } = {}) {
  const erroEmail = validarEmail(email);
  const erroTelefone = validarTelefone(telefone);
  return {
    valido: !erroEmail && !erroTelefone,
    erroEmail,
    erroTelefone,
    mensagem: erroEmail || erroTelefone || '',
  };
}
