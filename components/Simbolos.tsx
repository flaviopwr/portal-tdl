/** Brasão e flâmula do Tio da Lancha, definidos uma vez e reutilizados com <use href="#..."/>. */
export function Simbolos() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        <symbol id="crest-sm" viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="74" fill="#0B1F3A" stroke="#C9A54E" strokeWidth="5" />
          <circle cx="80" cy="80" r="62" fill="none" stroke="#C9A54E" strokeWidth="2.5" strokeDasharray="5 5" />
          <circle cx="80" cy="47" r="6" fill="none" stroke="#F4F1E8" strokeWidth="4" />
          <line x1="64" y1="58" x2="96" y2="58" stroke="#F4F1E8" strokeWidth="5" strokeLinecap="round" />
          <line x1="80" y1="53" x2="80" y2="116" stroke="#F4F1E8" strokeWidth="3" />
          <rect x="73" y="66" width="14" height="36" rx="2" fill="#3FBF8A" />
          <path d="M52,98 Q57,118 80,120 Q103,118 108,98" fill="none" stroke="#F4F1E8" strokeWidth="5" strokeLinecap="round" />
        </symbol>
        <symbol id="flag" viewBox="0 0 150 96">
          <line x1="8" y1="4" x2="8" y2="94" stroke="#C9A54E" strokeWidth="4" strokeLinecap="round" />
          <path d="M10,8 L146,46 L10,84 Z" fill="#C9A54E" />
          <path d="M18,18 L128,46 L18,74 Z" fill="none" stroke="#0B1F3A" strokeWidth="1.5" />
          <text x="39" y="58" textAnchor="middle" fontFamily="Bebas Neue, sans-serif" fontSize="30" fill="#0B1F3A">TdL</text>
          <rect x="64" y="50" width="6" height="10" fill="#0B1F3A" />
          <rect x="74" y="44" width="6" height="14" fill="#0B1F3A" />
          <rect x="84" y="40" width="6" height="12" fill="#0B1F3A" />
        </symbol>
        <path id="ring-topo" d="M25,80 A55,55 0 0,1 135,80" />
        <symbol id="crest" viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="76" fill="none" stroke="#C9A54E" strokeWidth="3" />
          <circle cx="80" cy="80" r="70" fill="none" stroke="#C9A54E" strokeWidth="1.5" strokeDasharray="3 3" />
          <circle cx="80" cy="80" r="46" fill="none" stroke="#C9A54E" strokeWidth="1.5" />
          <text fontFamily="Inter, sans-serif" fontSize="11" fontWeight="600" letterSpacing="1.8" fill="#C9A54E">
            <textPath href="#ring-topo" startOffset="50%" textAnchor="middle">TIO DA LANCHA CLUB</textPath>
          </text>
          <text x="80" y="142" textAnchor="middle" fontFamily="Inter, sans-serif" fontSize="12" fill="#C9A54E">★</text>
          <circle cx="80" cy="47" r="5" fill="none" stroke="#F4F1E8" strokeWidth="2.5" />
          <line x1="68" y1="57" x2="92" y2="57" stroke="#F4F1E8" strokeWidth="3" strokeLinecap="round" />
          <line x1="80" y1="52" x2="80" y2="112" stroke="#F4F1E8" strokeWidth="1.6" />
          <rect x="75" y="64" width="10" height="34" rx="1.5" fill="#3FBF8A" />
          <path d="M58,96 Q62,112 80,114 Q98,112 102,96" fill="none" stroke="#F4F1E8" strokeWidth="3" strokeLinecap="round" />
          <path d="M54,99 L58,91 L63,98 Z" fill="#F4F1E8" />
          <path d="M106,99 L102,91 L97,98 Z" fill="#F4F1E8" />
        </symbol>
      </defs>
    </svg>
  );
}
