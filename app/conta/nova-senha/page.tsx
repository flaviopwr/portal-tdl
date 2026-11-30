"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { traduzirErro } from "@/lib/auth-util";
import { authConfigurada } from "@/lib/supabase/config";
import { criarClienteNavegador } from "@/lib/supabase/cliente";

export default function NovaSenha() {
  const router = useRouter();
  const supabase = useMemo(() => (authConfigurada ? criarClienteNavegador() : null), []);
  const [logado, setLogado] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ texto: string; ok?: boolean } | null>(null);

  useEffect(() => {
    if (!supabase) return setLogado(false);
    supabase.auth.getSession().then(({ data }) => setLogado(Boolean(data.session)));
  }, [supabase]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const s1 = String(d.get("senha") ?? "");
    const s2 = String(d.get("repetir") ?? "");
    if (s1.length < 8) return setMsg({ texto: "A senha precisa ter pelo menos 8 caracteres." });
    if (s1 !== s2) return setMsg({ texto: "As duas senhas não são iguais." });
    const { error } = await supabase!.auth.updateUser({ password: s1 });
    if (error) return setMsg({ texto: traduzirErro(error.message) });
    setMsg({ texto: "Senha alterada. Levando você ao início…", ok: true });
    setTimeout(() => router.push("/"), 1500);
  }

  return (
    <section className="page-head band"><div className="wrap" style={{ maxWidth: 560 }}>
      <div className="eyebrow">Conta</div>
      <h1 className="display">Criar nova senha</h1>
      {logado === false && <p>O link para trocar a senha expirou ou já foi usado. Peça outro em Entrar › Esqueci minha senha.</p>}
      {logado && (
        <form onSubmit={enviar} noValidate style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 24 }}>
          <div className="field"><label htmlFor="n-senha">Nova senha</label><input id="n-senha" name="senha" type="password" autoComplete="new-password" minLength={8} /></div>
          <div className="field"><label htmlFor="n-repetir">Repita a nova senha</label><input id="n-repetir" name="repetir" type="password" autoComplete="new-password" /></div>
          {msg && <p className="err" role="status" style={msg.ok ? { color: "var(--up)" } : undefined}>{msg.texto}</p>}
          <button type="submit" className="btn" style={{ height: 52 }}>Salvar nova senha</button>
        </form>
      )}
    </div></section>
  );
}
