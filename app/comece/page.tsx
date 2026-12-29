import type { Metadata } from "next";
import Link from "next/link";
import { BotaoComece } from "@/components/Comece";
import { IconeRede } from "@/components/IconeRede";
import { REDES } from "@/lib/redes";

export const metadata: Metadata = {
  title: "Comece aqui",
  description: "O Tio da Lancha em um minuto: relatório semanal, carteira consolidada e calculadoras grátis, com linguagem simples.",
};

const RECURSOS = [
  { titulo: "Relatório semanal", texto: "Toda sexta, os grandes números da semana explicados sem economês: o que mexeu no mercado e o que isso muda na sua rota.", href: "/estrategia", link: "Ver a Estratégia" },
  { titulo: "Sua carteira num lugar só", texto: "Ações, cripto, Tesouro Direto e ETFs juntos, com a evolução do patrimônio mês a mês. No banco de dados, a carteira fica sem o seu nome.", href: "/portfolio", link: "Abrir o Portfolio" },
  { titulo: "Calculadoras", texto: "Juros compostos, reserva de emergência, quanto investir por mês e em quanto tempo você chega à meta. Abertas, sem cadastro.", href: "/ferramentas/calculadoras", link: "Usar as calculadoras" },
  { titulo: "Mercado e notícias", texto: "Cotações, Tesouro Direto, maiores altas e baixas do Ibovespa e as notícias que importam, num só lugar.", href: "/#cotacoes", link: "Ver as cotações" },
];

export default function Pagina() {
  return (
    <>
      <section className="hero comece-hero">
        <div className="wrap">
          <div className="eyebrow">Bem-vindo a bordo</div>
          <h1 className="display">Finanças com rota, sem cara de banco</h1>
          <p className="comece-lead">
            O Tio da Lancha junta o relatório semanal, a sua carteira e calculadoras num lugar só, com linguagem simples e um pouco de bom humor.
          </p>
          <div className="comece-acoes">
            <BotaoComece />
            <Link className="ghostbtn" href="/ferramentas/calculadoras">Ver as calculadoras</Link>
          </div>
        </div>
      </section>

      <section className="band" style={{ paddingTop: 8 }}>
        <div className="wrap">
          <div className="comece-grid">
            {RECURSOS.map((r) => (
              <article className="card comece-card" key={r.titulo}>
                <h2 className="display">{r.titulo}</h2>
                <p>{r.texto}</p>
                <Link href={r.href} className="comece-link">{r.link} →</Link>
              </article>
            ))}
          </div>

          <div className="comece-tio">
            <svg width="120" height="120" aria-hidden="true"><use href="#crest" /></svg>
            <div>
              <div className="eyebrow">Quem é o Tio</div>
              <h2 className="display">Aqui o Tio não dá dica de ação: ensina a pescar</h2>
              <p>
                Um tio sábio e bem-humorado, capitão que já atravessou muita tempestade. Ele explica os critérios, mostra as ferramentas e deixa a decisão com você.
                Longo prazo, sem especulação e sem produto financeiro para empurrar.
              </p>
              <p className="comece-breve"><b>Em breve:</b> curso básico gratuito, para quem está começando.</p>
            </div>
          </div>

          <div className="comece-redes">
            <div>
              <div className="eyebrow">Siga o Tio</div>
              <h2 className="display">O relatório em vídeos curtos</h2>
              <p>Os grandes números da semana, explicados em menos de um minuto, no Instagram e no YouTube.</p>
            </div>
            <div className="comece-redes-links">
              {REDES.filter((r) => r.videos).map((r) => (
                <a key={r.id} className="ghostbtn" href={r.href} target="_blank" rel="me noopener noreferrer">
                  <IconeRede id={r.id} tamanho={22} />
                  <span><b>{r.rotulo}</b><small>{r.usuario}</small></span>
                  <span aria-hidden="true">↗</span>
                  <span className="sr-only"> (abre em nova aba)</span>
                </a>
              ))}
            </div>
          </div>

          <div className="calc-cta comece-final">
            <div>
              <strong>Quem tem rota não tem pressa</strong>
              <p>Crie sua conta grátis em um clique, com a sua conta Google.</p>
            </div>
            <BotaoComece claro />
          </div>
          <p className="note" style={{ marginTop: 16 }}>Conteúdo educacional. Não é recomendação de investimento.</p>
        </div>
      </section>
    </>
  );
}
