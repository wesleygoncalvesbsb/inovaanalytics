"use client";
import { useState, useTransition } from "react";
import type { Perfil } from "@/lib/acesso";
import { salvarAcesso } from "./acoes";

export default function LinhaAcesso({ p, cidades, uso, eu }: { p: Perfil; cidades: { slug: string; nome: string }[]; uso?: { n: number; ultimo: string }; eu: boolean }) {
  const [liberado, setLiberado] = useState(p.liberado);
  const [papel, setPapel] = useState(p.papel);
  const [sel, setSel] = useState<string[]>(p.cidades ?? []);
  const [validade, setValidade] = useState(p.validade ?? "");
  const [abrir, setAbrir] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const mudou = liberado !== p.liberado || papel !== p.papel || validade !== (p.validade ?? "") || sel.join() !== (p.cidades ?? []).join();

  return (
    <tr className={`border-t border-slate-100 align-top ${!p.liberado ? "bg-amber-50/40" : ""}`}>
      <td className="px-4 py-3"><p className="font-semibold">{p.nome || "—"}{eu && <span className="ml-1 text-xs text-slate-500">(você)</span>}</p><p className="text-xs text-slate-500">{p.email}{p.organizacao ? ` · ${p.organizacao}` : ""}</p></td>
      <td className="px-4 py-3"><label className="inline-flex items-center gap-2"><input type="checkbox" checked={liberado} onChange={(e) => setLiberado(e.target.checked)} className="h-4 w-4 accent-[#0049db]" disabled={eu} /> {liberado ? "Sim" : "Não"}</label></td>
      <td className="px-4 py-3"><select value={papel} onChange={(e) => setPapel(e.target.value as Perfil["papel"])} disabled={eu} className="rounded-lg border border-slate-300 px-2 py-1"><option value="cliente">Cliente</option><option value="admin">Admin</option></select></td>
      <td className="px-4 py-3">
        <button type="button" onClick={() => setAbrir(!abrir)} className="text-left text-primary underline-offset-2 hover:underline">{sel.length ? sel.map((s) => cidades.find((c) => c.slug === s)?.nome ?? s).join(", ") : "Todas"}</button>
        {abrir && (
          <div className="mt-2 grid max-h-56 grid-cols-2 gap-1 overflow-auto rounded-xl border border-slate-200 p-2">
            {cidades.map((c) => (
              <label key={c.slug} className="flex items-center gap-1.5 text-xs"><input type="checkbox" className="accent-[#0049db]" checked={sel.includes(c.slug)} onChange={(e) => setSel(e.target.checked ? [...sel, c.slug] : sel.filter((x) => x !== c.slug))} />{c.nome}</label>
            ))}
          </div>
        )}
      </td>
      <td className="px-4 py-3"><input type="date" value={validade} onChange={(e) => setValidade(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1" aria-label="Validade do acesso" /></td>
      <td className="px-4 py-3 text-xs text-slate-600">{uso ? <>{uso.n} consultas<br />última {new Date(uso.ultimo).toLocaleDateString("pt-BR")}</> : "—"}</td>
      <td className="px-4 py-3 text-right">
        <button type="button" disabled={!mudou || salvando} onClick={() => iniciar(async () => {
          const r = await salvarAcesso(p.id, { liberado, papel, cidades: sel.length ? sel : null, validade: validade || null });
          setMsg(r.ok ? "Salvo" : r.erro ?? "Erro");
        })} className="rounded-lg bg-primary px-3 py-1.5 font-semibold text-white disabled:opacity-40">{salvando ? "Salvando…" : "Salvar"}</button>
        {msg && <p className="mt-1 text-xs text-slate-500">{msg}</p>}
      </td>
    </tr>
  );
}
