import Link from "next/link";
import { BotaoLogin } from "./Sessao";
import { GRUPO_WHATSAPP, REDES } from "@/lib/redes";
import { CreditoPWR } from "./CreditoPWR";
import { IconeRede } from "./IconeRede";

export function Rodape() {
  return (
    <footer className="foot">
      <div className="wrap main">
        <div className="id">
          <svg width="120" height="120" role="img" aria-label="Brasão Tio da Lancha: âncora com haste em forma de candle"><use href="#crest" /></svg>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <svg width="70" height="45" aria-hidden="true"><use href="#flag" /></svg>
              <span className="word">Tio da Lancha</span>
            </div>
            <p>Educação financeira, relatórios, cotações e estratégia para os membros do grupo.</p>
          </div>
        </div>
        <nav aria-label="Mapa do portal">
          <div><span className="h">Notícias</span><Link href="/noticias">Brasil</Link><Link href="/noticias">Renda fixa</Link><Link href="/noticias">Câmbio</Link></div>
          <div><span className="h">Mercado</span><Link href="/mercado">Cotações</Link><Link href="/mercado">Tesouro Direto</Link><Link href="/mercado">Altas e baixas</Link></div>
          <div><span className="h">Estratégia</span><Link href="/estrategia">Relatório semanal</Link><Link href="/busca">Buscar no acervo</Link><Link href="/portfolio">Portfolio</Link></div>
          <div><span className="h">Ferramentas</span><Link href="/diario-de-bordo">Diário de bordo</Link><Link href="/gerador-de-cenarios">Gerador de cenários</Link><Link href="/calculadoras">Calculadoras</Link></div>
          <div><span className="h">Conta</span><BotaoLogin aba="entrar">Entrar</BotaoLogin><BotaoLogin aba="criar">Criar conta grátis</BotaoLogin></div>
          <div>
            <span className="h">Redes</span>
            {REDES.map((r) => (
              <a key={r.id} className="rede" href={r.href} target="_blank" rel="me noopener noreferrer">
                <IconeRede id={r.id} />
                <span>{r.usuario}</span>
                <span className="sr-only"> no {r.rotulo} (abre em nova aba)</span>
              </a>
            ))}
            <a className="rede" href={GRUPO_WHATSAPP} target="_blank" rel="noopener noreferrer">
              <IconeRede id="whatsapp" />
              <span>Grupo no WhatsApp</span>
              <span className="sr-only"> (entrar pelo convite, abre em nova aba)</span>
            </a>
          </div>
        </nav>
      </div>
      <div className="legal"><div className="wrap">
        <span>© {new Date().getFullYear()} Tio da Lancha. Todos os direitos reservados.</span>
        <span>Conteúdo educacional. Não é recomendação de investimento.</span>
        <span><Link href="/privacidade">Política de privacidade</Link><Link href="/termos">Termos de uso</Link></span>
      </div></div>
      <div className="credito"><div className="wrap">
        {/* Rodapé marinho = fundo escuro: logo claro */}
        <CreditoPWR fundo="escuro" />
      </div></div>
    </footer>
  );
}
