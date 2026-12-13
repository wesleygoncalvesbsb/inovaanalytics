import Link from "next/link";
import { ArrowRight, Lock } from "lucide-react";
import { exigirAcesso, podeVer } from "@/lib/acesso";
import { indice } from "@/lib/dados";
import { fmt } from "@/lib/tipos";

export const metadata = { title: "Cidades" };

export default async function Inicio() {
  const p = await exigirAcesso();
  const ix = await indice();
  const cidades = Object.entries(ix.cidades);
  const minhas = cidades.filter(([s]) => podeVer(p, s));
  const outras = cidades.filter(([s]) => !podeVer(p, s));
  return (
    <div>
      <p className="mb-1 text-xs font-bold uppercase tracking-[0.14em] text-primary">Inteligência eleitoral</p>
      <h1 className="mb-2 text-3xl font-extrabold tracking-tight">Escolha a cidade</h1>
      <p className="mb-8 max-w-2xl text-slate-600">Veja onde cada candidato e partido teve votos em 2024 e quem é o eleitor de cada bairro e zona eleitoral.</p>
      {cidades.length === 0 && <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">Os dados ainda não foram processados. Rode a ação <strong>Dados do TSE</strong> no GitHub.</div>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {minhas.map(([slug, c]) => (
          <li key={slug}>
            <Link href={`/cidade/${slug}`} className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-primary hover:shadow-sm">
              <span className="flex items-center justify-between font-bold">{c.nome}<span className="text-xs font-semibold text-slate-500">{c.uf}</span></span>
              <span className="mt-1 text-sm text-slate-600">{c.perfil ? `${fmt(c.perfil.eleitores)} eleitores` : c.votos ? `${fmt(c.votos.eleitores_2024)} eleitores (2024)` : ""}</span>
              <span className="text-xs text-slate-500">{c.votos ? `${fmt(c.votos.locais)} locais de votação` : "Votos em processamento"}</span>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Abrir <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></span>
            </Link>
          </li>
        ))}
      </ul>
      {outras.length > 0 && (
        <div className="mt-10">
          <p className="mb-3 text-sm font-semibold text-slate-600">Outras cidades disponíveis</p>
          <ul className="flex flex-wrap gap-2">
            {outras.map(([slug, c]) => <li key={slug} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-500"><Lock className="h-3.5 w-3.5" />{c.nome}</li>)}
          </ul>
          <p className="mt-3 text-sm text-slate-600">Quer incluir outra cidade? <a className="font-semibold text-primary" href="https://wa.me/5561992050028?text=Ol%C3%A1!%20Quero%20incluir%20mais%20cidades%20no%20meu%20acesso%20ao%20InovaAnalytics.">Fale com a equipe</a>.</p>
        </div>
      )}
    </div>
  );
}
