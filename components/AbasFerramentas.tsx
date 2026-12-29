"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FERRAMENTAS } from "@/lib/ferramentas";

/** Mesmo visual das abas do Portfolio, mas cada aba tem endereço próprio: as Calculadoras seguem abertas ao público e no Google. */
export function AbasFerramentas() {
  const caminho = usePathname();
  return (
    <nav className="abas" aria-label="Ferramentas">
      {FERRAMENTAS.map((f) => {
        const ativa = caminho.startsWith(f.href);
        return <Link key={f.href} href={f.href} className={ativa ? "ativa" : undefined} aria-current={ativa ? "page" : undefined}>{f.rotulo}</Link>;
      })}
    </nav>
  );
}
