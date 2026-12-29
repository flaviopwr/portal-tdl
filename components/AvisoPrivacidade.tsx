"use client";

import { useState } from "react";

/**
 * Balão de mensagem fixo no topo das áreas pessoais (Portfolio e Diário financeiro), centralizado,
 * lembrando como os dados são guardados.
 * O X esconde só nesta visita: nada é guardado, então ele volta toda vez que a pessoa entra na página.
 */
const TEXTO_CARTEIRA = "Segurança é a nossa preocupação: ninguém mais vê a sua carteira no portal, e ela fica guardada com criptografia e sem o seu nome ou e-mail.";

export function AvisoPrivacidade({ texto = TEXTO_CARTEIRA }: { texto?: string }) {
  const [aberto, setAberto] = useState(true);
  if (!aberto) return null;
  return (
    <div className="priv-linha">
      <div className="priv-balao" role="note">
        <svg className="priv-cadeado" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <rect x="4.5" y="10.5" width="15" height="10.5" rx="2.2" fill="currentColor" />
          <path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="12" cy="15" r="1.6" fill="#fff" />
          <path d="M12 15.6v2.3" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        <p>{texto}</p>
        <button type="button" className="priv-x" aria-label="Fechar mensagem" onClick={() => setAberto(false)}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}
