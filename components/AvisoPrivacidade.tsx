"use client";

import { useState } from "react";

/**
 * Balão de mensagem fixo no topo do Portfolio, centralizado, lembrando como a carteira é guardada.
 * O X esconde só nesta visita: nada é guardado, então ele volta toda vez que a pessoa entra na página.
 */
export function AvisoPrivacidade() {
  const [aberto, setAberto] = useState(true);
  if (!aberto) return null;
  return (
    <div className="priv-linha">
      <div className="priv-balao" role="note">
        <p>Só você vê os seus dados, e no banco de dados a carteira fica guardada sem o seu nome nem o seu e-mail.</p>
        <button type="button" className="priv-x" aria-label="Fechar mensagem" onClick={() => setAberto(false)}>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" /></svg>
        </button>
      </div>
    </div>
  );
}
