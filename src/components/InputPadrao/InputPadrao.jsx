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
  erro = '',
  ...inputProps
}) {
  const id = useId();
  const [showPassword, setShowPassword] = useState(false);
  const inputRef = useRef(null);

  const inputType = obscureText
    ? (showPassword ? 'text' : 'password')
    : (keyboardType === 'email' ? 'email' : type);

  const maskConfig = mask ? maskConfigs[mask] : null;

  const handleChange = useCallback((e) => {
    if (!mask || !maskConfig) {
      onChange(e);
      return;
    }

    const rawValue = e.target.value;
    const masked = applyMask(rawValue, mask);


    const syntheticEvent = {
      ...e,
      target: { ...e.target, value: masked, name: e.target.name },
    };

    onChange(syntheticEvent);


    requestAnimationFrame(() => {
      if (inputRef.current) {
        const pos = masked.length;
        inputRef.current.setSelectionRange(pos, pos);
      }
    });
  }, [mask, maskConfig, onChange]);

  const resolvedPlaceholder = maskConfig ? maskConfig.placeholder : hint;

  const resolvedInputMode = maskConfig ? maskConfig.inputMode : inputProps.inputMode;


  const resolvedMaxLength = maskConfig ? maskConfig.maxLength : inputProps.maxLength;

  const erroId = erro ? `${id}-erro` : undefined;

  return (
    <div className="input-padrao">
      {label && <label htmlFor={id} className="input-padrao__label">{label}</label>}
      <div className={`input-padrao__wrapper${erro ? ' input-padrao__wrapper--erro' : ''}`}>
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
          aria-invalid={Boolean(erro)}
          aria-describedby={erroId}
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
      {erro && (
        <span id={erroId} className="input-padrao__erro form-error" role="alert">
          {erro}
        </span>
      )}
    </div>
  );
}
