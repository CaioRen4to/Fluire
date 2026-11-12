const DESENHOS = {
  self_improvement: <><circle cx="12" cy="4.5" r="2" /><path d="M9 9h6l2 5 4 2M9 9l-2 5-4 2M9 13v3l-5 3c3 3 6 2 8 0 2 2 5 3 8 0l-5-3v-3M8 21h8" /></>,
  event_available: <><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 10h16m-12 5 3 3 5-5" /></>,
  accessibility_new: <><circle cx="12" cy="4" r="2" /><path d="m4 8 8 2 8-2m-8 2v6m0 0-4 6m4-6 4 6" /></>,
  air: <><path d="M3 8h12a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h5a3 3 0 1 1-3 3" /></>,
  auto_awesome: <><path d="m10 4 2.2 6.8L19 13l-6.8 2.2L10 22l-2.2-6.8L1 13l6.8-2.2ZM19 1l1.1 3.9L24 6l-3.9 1.1L19 11l-1.1-3.9L14 6l3.9-1.1Z" /></>,
  north_east: <path d="M6 18 18 6M6 6h12v12" />,
  arrow_upward: <path d="M12 20V4m-7 7 7-7 7 7" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  restart_alt: <path d="M4 11a8 8 0 1 1 1.8 7M4 4v7h7" />,
  add: <path d="M12 5v14M5 12h14" />,
  mic: <><rect x="9" y="2" width="6" height="11" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 17v4m-4 0h8" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />,
  image: <><rect x="3" y="3" width="18" height="18" rx="3" /><circle cx="8.5" cy="8.5" r="1.5" /><path d="m21 15-5-5L5 21" /></>,
};

export default function ConsultorIcon({ nome, className = '' }) {
  return <svg className={`consultor-icon ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{DESENHOS[nome]}</svg>;
}
