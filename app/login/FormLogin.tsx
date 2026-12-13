"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

type Modo = "entrar" | "criar" | "senha";
const campo = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20";

export default function FormLogin() {
  const [modo, setModo] = useState<Modo>("entrar");
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const router = useRouter();
  const volta = useSearchParams().get("volta") || "/";
  const site = process.env.NEXT_PUBLIC_SITE_URL || (typeof window !== "undefined" ? window.location.origin : "");

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email") || "").trim(), senha = String(f.get("senha") || "");
    setEnviando(true); setMsg(null);
    const sb = supabaseNavegador();
    try {
      if (modo === "entrar") {
        const { error } = await sb.auth.signInWithPassword({ email, password: senha });
        if (error) throw new Error(error.message.includes("Invalid") ? "E-mail ou senha incorretos." : error.message.includes("confirm") ? "Confirme o seu e-mail pelo link que enviamos." : error.message);
        router.replace(volta.startsWith("/") ? volta : "/");
        router.refresh();
      } else if (modo === "criar") {
        if (senha.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
        const { error } = await sb.auth.signUp({ email, password: senha, options: { emailRedirectTo: `${site}/auth/callback?volta=/aguardando`, data: { nome: f.get("nome"), organizacao: f.get("organizacao") } } });
        if (error) throw new Error(error.message);
        setMsg({ ok: true, t: "Conta criada. Confirme o e-mail pelo link que enviamos. Depois, a equipe da Inovação Política libera o seu acesso." });
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${site}/auth/callback?volta=/nova-senha` });
        if (error) throw new Error(error.message);
        setMsg({ ok: true, t: "Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha." });
      }
    } catch (err) {
      setMsg({ ok: false, t: (err as Error).message });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div>
      <h2 className="mb-1 text-2xl font-bold">{modo === "entrar" ? "Entrar" : modo === "criar" ? "Pedir acesso" : "Nova senha"}</h2>
      <p className="mb-6 text-sm text-slate-600">{modo === "entrar" ? "Acesse com o e-mail liberado pela Inovação Política." : modo === "criar" ? "Crie a sua conta. O acesso é liberado pela nossa equipe." : "Enviaremos um link para o seu e-mail."}</p>
      <form onSubmit={enviar} className="grid gap-3">
        {modo === "criar" && (
          <>
            <p><label htmlFor="nome" className="mb-1 block text-xs font-semibold text-slate-700">Nome</label><input id="nome" name="nome" required autoComplete="name" className={campo} /></p>
            <p><label htmlFor="organizacao" className="mb-1 block text-xs font-semibold text-slate-700">Campanha, partido ou empresa</label><input id="organizacao" name="organizacao" className={campo} /></p>
          </>
        )}
        <p><label htmlFor="email" className="mb-1 block text-xs font-semibold text-slate-700">E-mail</label><input id="email" name="email" type="email" required autoComplete="email" className={campo} /></p>
        {modo !== "senha" && (
          <p><label htmlFor="senha" className="mb-1 block text-xs font-semibold text-slate-700">Senha</label><input id="senha" name="senha" type="password" required autoComplete={modo === "criar" ? "new-password" : "current-password"} minLength={modo === "criar" ? 8 : undefined} className={campo} /></p>
        )}
        {msg && <p role="alert" className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}
        <button disabled={enviando} className="mt-1 rounded-xl bg-primary px-4 py-3 font-semibold text-white hover:bg-primary-700 disabled:opacity-60">
          {enviando ? "Aguarde…" : modo === "entrar" ? "Entrar" : modo === "criar" ? "Criar conta" : "Enviar link"}
        </button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm">
        {modo !== "entrar" ? <button type="button" className="font-semibold text-primary" onClick={() => { setModo("entrar"); setMsg(null); }}>Já tenho acesso</button>
          : <button type="button" className="font-semibold text-primary" onClick={() => { setModo("criar"); setMsg(null); }}>Pedir acesso</button>}
        {modo === "entrar" && <button type="button" className="text-slate-600 hover:text-slate-900" onClick={() => { setModo("senha"); setMsg(null); }}>Esqueci a senha</button>}
      </div>
    </div>
  );
}
