"use client";

import { useRouter } from "next/navigation";
import { Aviso } from "./Aviso";
import { useSessao } from "./Sessao";

/** Aviso que sobrevive à troca de página e ao fim da sessão (ex.: "Conta excluída"). */
export function AvisoGlobal() {
  const { aviso, fecharAviso } = useSessao();
  const router = useRouter();
  if (!aviso) return null;
  const fechar = () => {
    fecharAviso();
    if (aviso.irPara) {
      router.push(aviso.irPara);
      router.refresh();
    }
  };
  return (
    <Aviso titulo={aviso.titulo} aoFechar={fechar}>
      <p role="status">{aviso.texto}</p>
      {aviso.nota && <p className="note">{aviso.nota}</p>}
      <div className="botoes">
        <button type="button" className="btn" style={{ height: 46 }} data-foco onClick={fechar}>
          {aviso.irPara === "/" ? "Ir para o início" : "Fechar"}
        </button>
      </div>
    </Aviso>
  );
}
