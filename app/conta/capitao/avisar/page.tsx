import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AvisarMembros } from "@/components/AvisarMembros";
import { Bloqueio } from "@/components/Sessao";
import { edicaoRecente, semanaDe, textosDoAviso } from "@/lib/aviso";
import { acessoCapitao, edicaoAtual } from "@/lib/avisar-servidor";
import { dataBR } from "@/lib/formatos";
import { hojeSP } from "@/lib/patrimonio";

export const metadata: Metadata = { title: "Avisar membros", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export const preferredRegion = "gru1";

export default async function Pagina() {
  const acesso = await acessoCapitao();
  if (acesso === "negado") notFound();
  const { data, pdf, resumo } = acesso === "ok" ? await edicaoAtual() : { data: null, pdf: null, resumo: null };
  return (
    <>
      <section className="page-head"><div className="wrap">
        <div className="eyebrow"><Link href="/conta/capitao">Painel do capitão</Link></div>
        <h1 className="display">Avisar membros</h1>
        {resumo && <p>{resumo.edicao ? `Edição #${resumo.edicao}` : "Edição"} de {dataBR(resumo.data)} · {semanaDe(resumo.data)}</p>}
      </div></section>
      <section className="band" style={{ paddingTop: 16 }}><div className="wrap">
        {acesso === "sem-login" ? <Bloqueio /> : resumo ? (
          <>
            {!edicaoRecente(resumo.data, hojeSP()) && <p className="av-alerta" role="note">Esta é a edição de {dataBR(resumo.data)}. A nova aparece aqui até 10 minutos depois de a rotina de sexta terminar.</p>}
            <AvisarMembros textos={textosDoAviso(resumo)} pdf={pdf} arquivo={`tio-da-lancha-${resumo.data}.png`} />
          </>
        ) : (
          <p className="av-alerta" role="note">{data ? `O PDF de ${dataBR(data)} está na pasta, mas falta o arquivo Resumo_Semanal_${data}.json, de onde saem os números do aviso.` : "Não consegui consultar a pasta dos relatórios agora. Tente de novo em alguns minutos."}</p>
        )}
      </div></section>
    </>
  );
}
