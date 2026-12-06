import Link from "next/link";
import { BotaoLogin } from "./Sessao";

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
            <p>Relatórios, cotações e estratégia para os membros do grupo. Navegando pelos mercados, semana a semana.</p>
          </div>
        </div>
        <nav aria-label="Mapa do portal">
          <div><span className="h">Notícias</span><Link href="/noticias">Brasil</Link><Link href="/noticias">Renda fixa</Link><Link href="/noticias">Câmbio</Link></div>
          <div><span className="h">Mercado</span><Link href="/mercado">Cotações</Link><Link href="/mercado">Tesouro Direto</Link><Link href="/mercado">Altas e baixas</Link></div>
          <div><span className="h">Estratégia</span><Link href="/estrategia">Relatório semanal</Link><Link href="/busca">Buscar no acervo</Link><Link href="/calculadoras">Calculadoras</Link><Link href="/portfolio">Portfolio</Link></div>
          <div><span className="h">Conta</span><BotaoLogin aba="entrar">Entrar</BotaoLogin><BotaoLogin aba="criar">Criar conta grátis</BotaoLogin></div>
        </nav>
      </div>
      <div className="legal"><div className="wrap">
        <span>© {new Date().getFullYear()} Tio da Lancha. Todos os direitos reservados.</span>
        <span>Conteúdo educacional. Não é recomendação de investimento.</span>
        <span><Link href="/privacidade">Política de privacidade</Link><Link href="/termos">Termos de uso</Link></span>
      </div></div>
    </footer>
  );
}
