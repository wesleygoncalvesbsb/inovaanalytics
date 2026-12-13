"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Marca from "@/components/Marca";
import { supabaseNavegador } from "@/lib/supabase/client";

export default function NovaSenha() {
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const senha = String(new FormData(e.currentTarget).get("senha") || "");
    if (senha.length < 8) return setMsg("A senha precisa ter pelo menos 8 caracteres.");
    const { error } = await supabaseNavegador().auth.updateUser({ password: senha });
    if (error) return setMsg(error.message);
    router.replace("/");
  }
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={enviar} className="grid w-full max-w-sm gap-3">
        <Marca />
        <h1 className="mt-6 text-2xl font-bold">Crie a sua nova senha</h1>
        <label htmlFor="senha" className="text-xs font-semibold text-slate-700">Nova senha</label>
        <input id="senha" name="senha" type="password" minLength={8} required autoComplete="new-password" className="rounded-xl border border-slate-300 px-3 py-2.5" />
        {msg && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{msg}</p>}
        <button className="rounded-xl bg-primary px-4 py-3 font-semibold text-white">Salvar</button>
      </form>
    </main>
  );
}
