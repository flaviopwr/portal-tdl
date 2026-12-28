import { siInstagram, siWhatsapp, siX, siYoutube } from "simple-icons";

/** Ícones oficiais das redes (pacote Simple Icons, CC0), em uma cor só, como pedem as marcas para links de perfil. */
const ICONES = { instagram: siInstagram, youtube: siYoutube, x: siX, whatsapp: siWhatsapp } as const;

export type IdRede = keyof typeof ICONES;

export function IconeRede({ id, tamanho = 18 }: { id: IdRede; tamanho?: number }) {
  return (
    <svg className="icone-rede" width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d={ICONES[id].path} />
    </svg>
  );
}
