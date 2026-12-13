import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { exigirAcesso, podeVer } from "@/lib/acesso";
import { indice } from "@/lib/dados";
import Abas from "./Abas";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const c = (await indice()).cidades[slug];
  return { title: c ? `${c.nome} (${c.uf})` : "Cidade" };
}

export default async function Cidade({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ aba?: string }> }) {
  const { slug } = await params;
  const { aba } = await searchParams;
  const p = await exigirAcesso();
  const ix = await indice();
  const c = ix.cidades[slug];
  if (!c || !podeVer(p, slug)) notFound();
  return (
    <div>
      <Link href="/" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-primary"><ChevronLeft className="h-4 w-4" /> Cidades</Link>
      <h1 className="mb-1 text-3xl font-extrabold tracking-tight">{c.nome} <span className="text-slate-400">{c.uf}</span></h1>
      <p className="mb-6 text-sm text-slate-600">{[c.votos && `${c.votos.locais.toLocaleString("pt-BR")} locais de votação em 2024`, c.perfil && `${c.perfil.eleitores.toLocaleString("pt-BR")} eleitores ${c.perfil.referencia === "ATUAL" ? "no cadastro mais recente" : `no cadastro de ${c.perfil.referencia}`}`].filter(Boolean).join(" · ")}</p>
      <Abas slug={slug} nome={c.nome} inicial={aba === "perfil" ? "perfil" : "votos"} />
    </div>
  );
}
