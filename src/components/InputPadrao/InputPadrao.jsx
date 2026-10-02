import { useId, useState, useCallback, useRef } from 'react';
import { applyMask, maskConfigs } from '../../utils/inputMasks';
import './InputPadrao.css';

export default function InputPadrao({
  label,
  hint,
  value,
  onChange,
  icone,
  type = 'text',
  obscureText = false,
  keyboardType,
  required = false,
  disabled = false,
  name,
  mask,
  ...inputProps
}) {
  const id = useId();
  const [showPassword, setShowPassword] = useState(false);
  const inputRef = useRef(null);

  const inputType = obscureText
    ? (showPassword ? 'text' : 'password')
    : (keyboardType === 'email' ? 'email' : type);

  // Configuração da máscara (se aplicável)
  const maskConfig = mask ? maskConfigs[mask] : null;

  const handleChange = useCallback((e) => {
    if (!mask || !maskConfig) {
      onChange(e);
      return;
    }

    const rawValue = e.target.value;
    const masked = applyMask(rawValue, mask);

    // Cria um evento sintético com o valor mascarado
    const syntheticEvent = {
      ...e,
      target: { ...e.target, value: masked, name: e.target.name },
    };

    onChange(syntheticEvent);

    // Posiciona o cursor no final do texto após a máscara ser aplicada
    requestAnimationFrame(() => {
      if (inputRef.current) {
        const pos = masked.length;
        inputRef.current.setSelectionRange(pos, pos);
      }
    });
  }, [mask, maskConfig, onChange]);

  // Resolve placeholder: usa o da máscara se disponível, senão o hint
  const resolvedPlaceholder = maskConfig ? maskConfig.placeholder : hint;

  // Resolve inputMode: usa o da máscara para forçar teclado numérico
  const resolvedInputMode = maskConfig ? maskConfig.inputMode : inputProps.inputMode;

  // Resolve maxLength
  const resolvedMaxLength = maskConfig ? maskConfig.maxLength : inputProps.maxLength;

  return (
    <div className="input-padrao">
      {label && <label htmlFor={id} className="input-padrao__label">{label}</label>}
      <div className="input-padrao__wrapper">
        {icone && (
          <span aria-hidden="true" className="input-padrao__icon material-icons-outlined">{icone}</span>
        )}
        <input
          {...inputProps}
          ref={inputRef}
          id={id}
          className="input-padrao__field"
          type={mask ? 'text' : inputType}
          placeholder={resolvedPlaceholder}
          value={value}
          onChange={handleChange}
          required={required}
          disabled={disabled}
          name={name}
          inputMode={resolvedInputMode}
          maxLength={resolvedMaxLength}
          autoComplete={obscureText ? 'current-password' : 'off'}
        />
        {obscureText && (
          <button
            type="button"
            className="input-padrao__toggle"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            aria-pressed={showPassword}
            disabled={disabled}
          >
            <span aria-hidden="true" className="material-icons-outlined">
              {showPassword ? 'visibility_off' : 'visibility'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
