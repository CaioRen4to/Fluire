export default function SelectFinanceiro({ label, icone, value, onChange, children, disabled = false }) {
  return (
    <label className="financeiro-campo">
      <span className="financeiro-campo__label">{label}</span>
      <span className="select-wrapper">
        <span aria-hidden="true" className="material-icons-outlined select-wrapper__icon">{icone}</span>
        <select className="select-wrapper__select" value={value} onChange={onChange} disabled={disabled}>
          {children}
        </select>
        <span aria-hidden="true" className="material-icons select-wrapper__arrow">expand_more</span>
      </span>
    </label>
  );
}
