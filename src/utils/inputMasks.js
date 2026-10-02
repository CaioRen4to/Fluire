/**
 * inputMasks.js
 *
 * Máscaras de input para campos de horário, telefone e data.
 * O usuário digita apenas os números e os separadores são preenchidos automaticamente.
 *
 * Uso:
 *   import { applyMask, maskConfigs } from '../utils/inputMasks';
 *   const formatted = applyMask('0800', 'horario'); // "08:00"
 */

const maskConfigs = {
  /**
   * Horário — HH:MM
   * Máscara: DD:DD  (D = dígito)
   * Separador ":" é inserido automaticamente após os 2 primeiros dígitos.
   */
  horario: {
    pattern: '##:##',
    placeholder: 'HH:MM',
    maxLength: 5,
    inputMode: 'numeric',
  },

  /**
   * Telefone — (XX) XXXXX-XXXX
   * Formato brasileiro com DDD.
   */
  telefone: {
    pattern: '(##) #####-####',
    placeholder: '(00) 00000-0000',
    maxLength: 15,
    inputMode: 'tel',
  },

  /**
   * Data — DD/MM/AAAA
   * Formato brasileiro.
   */
  data: {
    pattern: '##/##/####',
    placeholder: 'DD/MM/AAAA',
    maxLength: 10,
    inputMode: 'numeric',
  },
};

/**
 * Aplica a máscara a um valor bruto.
 * Remove tudo que não é dígito e encaixa no pattern.
 *
 * @param {string} rawValue — valor digitado pelo usuário
 * @param {string} maskName — nome da máscara: 'horario' | 'telefone' | 'data'
 * @returns {string} valor formatado com a máscara
 */
function applyMask(rawValue, maskName) {
  const config = maskConfigs[maskName];
  if (!config) return rawValue;

  // Extrai apenas dígitos do valor
  const digits = (rawValue || '').replace(/\D/g, '');
  const { pattern } = config;

  let result = '';
  let digitIndex = 0;

  for (let i = 0; i < pattern.length && digitIndex < digits.length; i++) {
    if (pattern[i] === '#') {
      result += digits[digitIndex];
      digitIndex++;
    } else {
      // Caractere fixo da máscara (: / - ( ) espaço)
      result += pattern[i];
    }
  }

  return result;
}

/**
 * Remove a máscara, retornando apenas dígitos.
 *
 * @param {string} maskedValue — valor com máscara
 * @returns {string} apenas os dígitos
 */
function unmask(maskedValue) {
  return (maskedValue || '').replace(/\D/g, '');
}

/**
 * Converte valor mascarado de data (DD/MM/AAAA) para formato ISO (AAAA-MM-DD).
 * Útil para enviar ao backend/API.
 *
 * @param {string} maskedDate — data no formato DD/MM/AAAA
 * @returns {string} data no formato AAAA-MM-DD ou string vazia
 */
function maskedDateToISO(maskedDate) {
  const digits = unmask(maskedDate);
  if (digits.length !== 8) return maskedDate; // retorna como está se incompleto
  const dd = digits.slice(0, 2);
  const mm = digits.slice(2, 4);
  const aaaa = digits.slice(4, 8);
  return `${aaaa}-${mm}-${dd}`;
}

/**
 * Converte data ISO (AAAA-MM-DD) para formato mascarado (DD/MM/AAAA).
 * Útil para exibir no input ao carregar dados da API.
 *
 * @param {string} isoDate — data no formato AAAA-MM-DD
 * @returns {string} data no formato DD/MM/AAAA ou string vazia
 */
function isoToMaskedDate(isoDate) {
  if (!isoDate) return '';
  const digits = isoDate.replace(/\D/g, '');
  if (digits.length !== 8) return isoDate;
  const aaaa = digits.slice(0, 4);
  const mm = digits.slice(4, 6);
  const dd = digits.slice(6, 8);
  return `${dd}/${mm}/${aaaa}`;
}

export { maskConfigs, applyMask, unmask, maskedDateToISO, isoToMaskedDate };
