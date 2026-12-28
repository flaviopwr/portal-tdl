"use client";

import { createContext, useContext } from "react";
import type { ResumoAtivos } from "@/lib/wealth";

/** Leva o total por classe da aba Ativos para a aba Wealth, sem sair do navegador. */
export const CtxAtivos = createContext<{ resumo: ResumoAtivos | null; informar: (r: ResumoAtivos) => void }>({ resumo: null, informar: () => {} });
export const useAtivos = () => useContext(CtxAtivos);
