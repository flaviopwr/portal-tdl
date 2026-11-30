import type { Metadata } from "next";
import Link from "next/link";
import { BotaoLogin } from "@/components/Sessao";

export const metadata: Metadata = { title: "Não deu para entrar" };

const TEXTOS: Record<string, string> = {
  access_denied: "Você cancelou a autorização ou o provedor recusou o acesso.",
  otp_expired: "O link do e-mail expirou ou já foi usado.",
  link: "O link é inválido, expirou ou já foi usado.",
};

export default async function ErroLogin({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo = "link" } = await searchParams;
  return (
    <section className="page-head band"><div className="wrap">
      <div className="eyebrow">Login</div>
      <h1 className="display">Não deu para entrar</h1>
      <p>{TEXTOS[motivo] ?? TEXTOS.link} Tente de novo; se o problema continuar, fale com quem administra o grupo.</p>
      <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
        <BotaoLogin className="pill">Tentar de novo</BotaoLogin>
        <Link href="/" className="ghostbtn">Voltar ao início</Link>
      </div>
    </div></section>
  );
}
