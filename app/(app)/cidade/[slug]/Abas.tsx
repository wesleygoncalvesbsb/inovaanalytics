"use client";
import { useState } from "react";
import { Map as MapIcon, Users } from "lucide-react";
import MapaVotos from "@/components/MapaVotos";
import PerfilEleitorado from "@/components/PerfilEleitorado";

export default function Abas({ slug, nome, inicial }: { slug: string; nome: string; inicial: "votos" | "perfil" }) {
  const [aba, setAba] = useState(inicial);
  const trocar = (a: "votos" | "perfil") => { setAba(a); history.replaceState(null, "", a === "perfil" ? "?aba=perfil" : location.pathname); };
  const b = (a: "votos" | "perfil", t: string, Icone: typeof Users) => (
    <button type="button" role="tab" aria-selected={aba === a} onClick={() => trocar(a)}
      className={`inline-flex items-center gap-2 border-b-2 px-1 pb-3 text-sm font-bold transition ${aba === a ? "border-primary text-primary" : "border-transparent text-slate-500 hover:text-slate-900"}`}>
      <Icone className="h-4 w-4" />{t}
    </button>
  );
  return (
    <div>
      <div role="tablist" className="mb-6 flex gap-6 border-b border-slate-200">
        {b("votos", "Mapa de votos", MapIcon)}
        {b("perfil", "Perfil do eleitorado", Users)}
      </div>
      <div role="tabpanel">{aba === "votos" ? <MapaVotos slug={slug} nomeCidade={nome} /> : <PerfilEleitorado slug={slug} nomeCidade={nome} />}</div>
    </div>
  );
}
