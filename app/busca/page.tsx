import type { Metadata } from "next";
import { Suspense } from "react";
import { ResultadosBusca } from "@/components/Interativos";
import { obterMembro } from "@/lib/auth";
import { analises, relatorios } from "@/lib/conteudo";
import { obterNoticias } from "@/lib/dados";
import { authConfigurada } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Busca" };

export default async function Busca() {
  const noticias = await obterNoticias();
  // Com Supabase, visitantes recebem só os títulos: o resumo nem sai do servidor.
  const bloqueado = authConfigurada ? !(await obterMembro()) : null;
  const docs = [...relatorios, ...analises].map((d) => (bloqueado ? { ...d, resumo: "" } : d));
  const nots = noticias.itens.map((n) => (bloqueado ? { ...n, resumo: "", link: "" } : n));
  return (
    <Suspense>
      <ResultadosBusca documentos={docs} noticias={nots} bloqueadoServidor={bloqueado} />
    </Suspense>
  );
}
