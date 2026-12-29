"use client";

import { excluirConta as excluirContaNoServidor } from "@/app/conta/acoes";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { criarClienteNavegador } from "@/lib/supabase/cliente";
import {
  CORRETORAS, ESTADOS, FAIXAS_INVESTIDAS, anosNascimento, formatarTelefone, inicial, validarPerfil,
  type PerfilBanco, type PerfilForm,
} from "@/lib/perfil";
import { Aviso } from "./Aviso";
import { Bloqueio, useSessao } from "./Sessao";

export type DadosIniciais = {
  modo: "real" | "simulado";
  id: string;
  email: string | null;
  fotoGoogle: string | null;
  perfil: PerfilBanco & { foto_removida: boolean };
};

type Erros = Partial<Record<keyof PerfilForm, string>>;

function paraForm(p: PerfilBanco): PerfilForm {
  return {
    nome: p.nome ?? "",
    telefone: p.telefone ? formatarTelefone(p.telefone) : "",
    ano_nascimento: p.ano_nascimento ? String(p.ano_nascimento) : "",
    corretora: p.corretora ?? "",
    faixa_investida: p.faixa_investida ?? "",
    estado: p.estado ?? "",
    cidade: p.cidade ?? "",
  };
}

export function Configuracoes({ dados, children }: { dados: DadosIniciais; children?: React.ReactNode }) {
  const { membro, usuario, sair, mostrarAviso } = useSessao();
  const router = useRouter();
  const real = dados.modo === "real";
  const supabase = useMemo(() => (real ? criarClienteNavegador() : null), [real]);

  const [form, setForm] = useState<PerfilForm>(() => paraForm(dados.perfil));
  const [erros, setErros] = useState<Erros>({});
  const [status, setStatus] = useState<{ texto: string; ok: boolean } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [fotoRemovida, setFotoRemovida] = useState(dados.perfil.foto_removida);
  const [cidades, setCidades] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const [excluindo, setExcluindo] = useState(false);
  const [erroExcluir, setErroExcluir] = useState<string | null>(null);
  const anos = useMemo(() => anosNascimento(), []);

  // Cidades do estado escolhido (lista do IBGE servida pelo próprio portal).
  useEffect(() => {
    if (!form.estado) return setCidades([]);
    let vivo = true;
    fetch(`/municipios/${form.estado}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: string[]) => vivo && setCidades(lista))
      .catch(() => vivo && setCidades([]));
    return () => {
      vivo = false;
    };
  }, [form.estado]);

  if (!real && !membro) return <Bloqueio />;

  const muda = (campo: keyof PerfilForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const valor = campo === "telefone" ? formatarTelefone(e.target.value) : e.target.value;
    setForm((f) => ({ ...f, [campo]: valor, ...(campo === "estado" ? { cidade: "" } : {}) }));
    setErros((x) => ({ ...x, [campo]: undefined }));
    setStatus(null);
  };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    const v = validarPerfil(form);
    if (!v.ok) {
      setErros(v.erros);
      setStatus({ texto: "Confira os campos marcados.", ok: false });
      return;
    }
    setErros({});
    if (!supabase) return setStatus({ texto: "Login simulado: nada foi gravado.", ok: true });
    setSalvando(true);
    try {
      const { error } = await supabase
        .from("perfis")
        .update({ ...v.dados, atualizado_em: new Date().toISOString() })
        .eq("id", dados.id);
      if (error) throw error;
      if (v.dados.nome !== usuario?.nomeCompleto) await supabase.auth.updateUser({ data: { nome_portal: v.dados.nome } });
      setForm(paraForm(v.dados));
      setStatus({ texto: "Alterações salvas.", ok: true });
      router.refresh();
    } catch {
      setStatus({ texto: "Não foi possível salvar agora. Tente de novo em instantes.", ok: false });
    } finally {
      setSalvando(false);
    }
  }

  async function trocarFoto(remover: boolean) {
    setStatus(null);
    if (supabase) {
      const { error } = await supabase.from("perfis").update({ foto_removida: remover, atualizado_em: new Date().toISOString() }).eq("id", dados.id);
      if (error) return setStatus({ texto: "Não foi possível mudar a foto agora.", ok: false });
      await supabase.auth.updateUser({ data: { foto_removida: remover } }); // atualiza a foto do cabeçalho
    }
    setFotoRemovida(remover);
  }

  async function excluirConta() {
    setExcluindo(true);
    setErroExcluir(null);
    try {
      if (supabase) {
        // No servidor: apaga a carteira e o Diário financeiro (anônimos) e depois a conta
        const r = await excluirContaNoServidor();
        if (!r.ok) throw new Error(r.erro);
        await supabase.auth.signOut({ scope: "local" });
      } else {
        await sair();
      }
      setConfirmar(false);
      mostrarAviso({
        titulo: "Conta excluída",
        texto: "A remoção foi concluída com sucesso. Todos os seus dados foram apagados do portal Tio da Lancha.",
        nota: "Se você entrava com o Google, pode também tirar a permissão do portal na sua conta Google, em myaccount.google.com/permissions.",
        irPara: "/",
      });
    } catch {
      setErroExcluir("Não foi possível concluir a exclusão agora. Tente de novo ou escreva para flaviopwr@gmail.com.");
    } finally {
      setExcluindo(false);
    }
  }

  const mostraFoto = dados.fotoGoogle && !fotoRemovida;
  const nomeAtual = form.nome || usuario?.nomeCompleto || "";

  return (
    <>
      <div className="config-titulo">Informações pessoais</div>
      <form className="config" onSubmit={salvar} noValidate>
        <div className="config-foto">
          {mostraFoto ? (
            <Image src={dados.fotoGoogle!} alt="Sua foto do perfil" width={160} height={160} />
          ) : (
            <div className="sem-foto" aria-hidden="true">{inicial(nomeAtual, dados.email)}</div>
          )}
          {mostraFoto && <button type="button" className="ghostbtn-claro" onClick={() => trocarFoto(true)}>Remover foto</button>}
          {!mostraFoto && dados.fotoGoogle && <button type="button" className="ghostbtn-claro" onClick={() => trocarFoto(false)}>Usar foto do Google</button>}
        </div>

        <div className="config-campos">
          <Campo id="c-nome" rotulo="Nome" erro={erros.nome}>
            <input id="c-nome" value={form.nome} onChange={muda("nome")} autoComplete="name" maxLength={80} required />
          </Campo>
          <Campo id="c-email" rotulo="E-mail" dica="O e-mail vem da sua conta de login e não pode ser alterado aqui.">
            <input id="c-email" value={dados.email ?? ""} readOnly />
          </Campo>
          <Campo id="c-tel" rotulo="Telefone (opcional)" erro={erros.telefone}>
            <input id="c-tel" value={form.telefone} onChange={muda("telefone")} inputMode="tel" autoComplete="tel-national" placeholder="(41) 99999-9999" />
          </Campo>
          <Campo id="c-ano" rotulo="Ano de nascimento (opcional)" erro={erros.ano_nascimento}>
            <select id="c-ano" value={form.ano_nascimento} onChange={muda("ano_nascimento")}>
              <option value="">Selecione…</option>
              {anos.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </Campo>
          <Campo id="c-corretora" rotulo="Principal corretora (opcional)" erro={erros.corretora}>
            <select id="c-corretora" value={form.corretora} onChange={muda("corretora")}>
              <option value="">Selecione…</option>
              {CORRETORAS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Campo>
          <Campo id="c-faixa" rotulo="Valor total investido (opcional)" erro={erros.faixa_investida} dica="Só a faixa, nunca o valor exato.">
            <select id="c-faixa" value={form.faixa_investida} onChange={muda("faixa_investida")}>
              <option value="">Selecione…</option>
              {FAIXAS_INVESTIDAS.map((f) => <option key={f.id} value={f.id}>{f.rotulo}</option>)}
            </select>
          </Campo>
          <Campo id="c-estado" rotulo="Estado (opcional)" erro={erros.estado}>
            <select id="c-estado" value={form.estado} onChange={muda("estado")}>
              <option value="">Selecione…</option>
              {ESTADOS.map(([uf, nome]) => <option key={uf} value={uf}>{nome}</option>)}
            </select>
          </Campo>
          <Campo id="c-cidade" rotulo="Cidade (opcional)" erro={erros.cidade}>
            <select id="c-cidade" value={form.cidade} onChange={muda("cidade")} disabled={!form.estado}>
              <option value="">{form.estado ? "Selecione…" : "Escolha o estado primeiro"}</option>
              {form.cidade && !cidades.includes(form.cidade) && <option value={form.cidade}>{form.cidade}</option>}
              {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Campo>
          <div className="config-acoes">
            <button type="submit" className="btn" disabled={salvando}>{salvando ? "Salvando…" : "Salvar alterações"}</button>
            {status && <p className={status.ok ? "ok" : "err"} role="status">{status.texto}</p>}
          </div>
        </div>
      </form>

      {children}

      <section className="perigo" aria-labelledby="t-excluir">
        <h2 id="t-excluir">Excluir conta</h2>
        <p>Apaga sua conta e todos os seus dados do portal (nome, e-mail, foto, dados do perfil, carteira do Portfolio, Wealth, Diário financeiro e registros de login). Não dá para desfazer.</p>
        <button type="button" className="btn-perigo" onClick={() => setConfirmar(true)}>Excluir minha conta</button>
      </section>

      {confirmar && (
        <Aviso perigoso titulo="Excluir sua conta?" aoFechar={() => !excluindo && setConfirmar(false)}>
          <p>Isto apaga de forma definitiva:</p>
          <ul>
            <li>sua conta e o acesso à área de membros;</li>
            <li>nome, e-mail e foto;</li>
            <li>telefone, ano de nascimento, corretora, faixa de valor, estado, cidade e as respostas do Embarque;</li>
            <li>sua carteira no Portfolio e o histórico dela;</li>
            <li>os bens, dívidas e fechamentos da sua Wealth;</li>
            <li>as receitas, as despesas e o orçamento do seu Diário financeiro;</li>
            <li>os registros dos seus logins.</li>
          </ul>
          <p>Você pode criar uma conta nova quando quiser, mas os dados de hoje não voltam.</p>
          {erroExcluir && <p className="err" role="alert">{erroExcluir}</p>}
          <div className="botoes">
            <button type="button" className="ghostbtn-claro" onClick={() => setConfirmar(false)} disabled={excluindo}>Cancelar</button>
            <button type="button" className="btn-perigo" onClick={excluirConta} disabled={excluindo} data-foco>
              {excluindo ? "Excluindo…" : "Sim, excluir tudo"}
            </button>
          </div>
        </Aviso>
      )}

    </>
  );
}

function Campo({ id, rotulo, erro, dica, children }: { id: string; rotulo: string; erro?: string; dica?: string; children: React.ReactNode }) {
  return (
    <div className="field">
      <label htmlFor={id}>{rotulo}</label>
      {children}
      {dica && !erro && <p className="dica">{dica}</p>}
      {erro && <p className="err" role="alert">{erro}</p>}
    </div>
  );
}
