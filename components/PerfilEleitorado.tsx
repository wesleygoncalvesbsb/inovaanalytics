"use client";
// Perfil do eleitorado: gênero, idade, escolaridade e raça/cor (quando o TSE divulga) da cidade, de uma zona
// ou de um bairro, com mapa dos locais de votação coloridos pelo indicador escolhido e tabela por bairro.
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Users } from "lucide-react";
import { type ArquivoPerfil, type Nivel, unidades, fmt, pct, baixarCsv, corRampa } from "@/lib/tipos";
import { Seg, Grupo, Card, Barra, Legenda, Carregando, Aviso } from "./MapaVotos";
import type { Ponto } from "./Mapa";

const Mapa = dynamic(() => import("./Mapa"), { ssr: false, loading: () => <div className="h-full min-h-[22rem] animate-pulse rounded-2xl bg-slate-100" /> });

type Soma = { g: number[]; i: number[]; e: number[]; r: number[]; d: number; total: number };
const INDICADORES = [
  { id: "mulheres", t: "% mulheres", f: (s: Soma) => s.g[0] },
  { id: "jovens", t: "% de 16 a 24 anos", f: (s: Soma) => s.i[0] + s.i[1] },
  { id: "idosos", t: "% com 60 anos ou mais", f: (s: Soma) => s.i[5] + s.i[6] },
  { id: "superior", t: "% com ensino superior", f: (s: Soma) => s.e[3] },
  { id: "fundamental", t: "% até fundamental incompleto", f: (s: Soma) => s.e[0] },
] as const;
type Ind = (typeof INDICADORES)[number]["id"];

export default function PerfilEleitorado({ slug, nomeCidade }: { slug: string; nomeCidade: string }) {
  const [d, setD] = useState<ArquivoPerfil | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [nivel, setNivel] = useState<Exclude<Nivel, "local">>("bairro");
  const [filtro, setFiltro] = useState<string>("");
  const [ind, setInd] = useState<Ind>("jovens");
  const [ordem, setOrdem] = useState<"eleitores" | "indicador">("eleitores");

  useEffect(() => {
    let vivo = true;
    setD(null); setErro(null);
    fetch(`/api/dados/${slug}/perfil`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(r.status === 404 ? "Perfil do eleitorado ainda não disponível para esta cidade." : `Erro ${r.status}`)))
      .then((x) => vivo && setD(x)).catch((e) => vivo && setErro(String(e)));
    return () => { vivo = false; };
  }, [slug]);

  const somar = (ids: number[]): Soma => {
    const dm = d!.dims;
    const s: Soma = { g: dm.genero.map(() => 0), i: dm.idade.map(() => 0), e: dm.escolaridade.map(() => 0), r: dm.raca.map(() => 0), d: 0, total: 0 };
    for (const k of ids) {
      const p = d!.local[k];
      p[0].forEach((v, j) => (s.g[j] += v)); p[1].forEach((v, j) => (s.i[j] += v)); p[2].forEach((v, j) => (s.e[j] += v));
      p[3].forEach((v, j) => (s.r[j] += v)); s.d += p[4];
    }
    s.total = s.g.reduce((a, b) => a + b, 0);
    return s;
  };

  const porBairro = useMemo(() => (d ? unidades(d.locais, "bairro") : []), [d]);
  const porZona = useMemo(() => (d ? unidades(d.locais, "zona") : []), [d]);
  const opcoes = nivel === "zona" ? porZona : porBairro;
  const idsFiltro = useMemo(() => {
    if (!d) return [];
    if (!filtro) return d.locais.map((_, i) => i);
    return opcoes.find((u) => u.chave === filtro)?.locais ?? [];
  }, [d, filtro, opcoes]);
  const s = useMemo(() => (d ? somar(idsFiltro) : null), [d, idsFiltro]); // eslint-disable-line react-hooks/exhaustive-deps
  const sCidade = useMemo(() => (d ? somar(d.locais.map((_, i) => i)) : null), [d]); // eslint-disable-line react-hooks/exhaustive-deps
  const indicador = INDICADORES.find((x) => x.id === ind)!;

  const tabela = useMemo(() => {
    if (!d) return [];
    return opcoes.map((u) => {
      const x = somar(u.locais);
      return { u, x, v: x.total ? (100 * indicador.f(x)) / x.total : 0 };
    }).sort((a, b) => (ordem === "eleitores" ? b.x.total - a.x.total : b.v - a.v));
  }, [d, opcoes, ind, ordem]); // eslint-disable-line react-hooks/exhaustive-deps

  const pontos: Ponto[] = useMemo(() => {
    if (!d) return [];
    const conj = new Set(idsFiltro);
    const vals = d.locais.map((_, k) => { const x = somar([k]); return x.total ? (100 * indicador.f(x)) / x.total : 0; });
    const validos = vals.filter((_, k) => d.locais[k][5] != null);
    const ord = [...validos].sort((a, b) => a - b);
    const q = (v: number) => (ord.length ? ord.findIndex((x) => x >= v) / ord.length : 0);
    const maxE = Math.max(1, ...d.locais.map((l) => l[7]));
    return d.locais.flatMap((l, k) => (l[5] == null || l[6] == null ? [] : [{
      chave: String(k), lat: l[5], lon: l[6],
      raio: 3 + 9 * Math.sqrt(somar([k]).total / maxE || l[7] / maxE),
      cor: filtro && !conj.has(k) ? "#e2e8f0" : corRampa(q(vals[k]) * 0.999),
      dica: `<strong>${l[2]}</strong><br>${l[4] || ""} · Zona ${l[0]}<br>${indicador.t}: ${pct(vals[k])}`,
    }]));
  }, [d, ind, idsFiltro, filtro]); // eslint-disable-line react-hooks/exhaustive-deps

  if (erro) return <Aviso texto={erro} />;
  if (!d || !s || !sCidade) return <Carregando />;
  const P = (v: number, t = s.total) => (t ? (100 * v) / t : 0);
  const rotuloFiltro = filtro ? opcoes.find((u) => u.chave === filtro)?.rotulo : nomeCidade;

  function exportar() {
    const dm = d!.dims;
    baixarCsv(`inovaanalytics-${slug}-perfil-${nivel}.csv`, [
      [`Perfil do eleitorado por ${nivel} — ${nomeCidade} — referência ${d!.referencia}`], [],
      [nivel === "zona" ? "Zona" : "Bairro", "Eleitores", ...dm.genero, ...dm.idade, ...dm.escolaridade, ...dm.raca, "Com deficiência"],
      ...tabela.map(({ u, x }) => [u.rotulo, x.total, ...x.g, ...x.i, ...x.e, ...x.r, x.d]),
    ]);
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <Grupo rotulo="Recorte"><Seg valor={nivel} opcoes={[["bairro", "Bairro"], ["zona", "Zona"]]} onChange={(v) => { setNivel(v as "bairro" | "zona"); setFiltro(""); }} /></Grupo>
        <div className="min-w-[14rem] flex-1">
          <label htmlFor="filtro-perfil" className="mb-1 block text-xs font-semibold text-slate-600">{nivel === "zona" ? "Zona" : "Bairro"}</label>
          <select id="filtro-perfil" value={filtro} onChange={(e) => setFiltro(e.target.value)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
            <option value="">Cidade toda</option>
            {[...opcoes].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true })).map((u) => <option key={u.chave} value={u.chave}>{u.rotulo}</option>)}
          </select>
        </div>
        <div className="min-w-[14rem]">
          <label htmlFor="ind-perfil" className="mb-1 block text-xs font-semibold text-slate-600">Cor do mapa</label>
          <select id="ind-perfil" value={ind} onChange={(e) => setInd(e.target.value as Ind)} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm">
            {INDICADORES.map((x) => <option key={x.id} value={x.id}>{x.t}</option>)}
          </select>
        </div>
      </div>

      <div>
        <h2 className="text-xl font-bold text-slate-900">Eleitorado {filtro ? `· ${rotuloFiltro}` : `de ${nomeCidade}`}</h2>
        <p className="text-sm text-slate-600">Cadastro eleitoral do TSE, referência {d.referencia === "ATUAL" ? "mais recente" : d.referencia}{filtro ? ` · comparação com a média da cidade` : ""}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Card icone={<Users className="h-4 w-4" />} rotulo="Eleitores" valor={fmt(s.total)} sub={filtro ? `${pct(P(s.total, sCidade.total))} da cidade` : `${fmt(d.locais.length)} locais de votação`} destaque />
        {INDICADORES.map((x) => {
          const v = P(x.f(s)), c = P(x.f(sCidade), sCidade.total);
          return <Card key={x.id} rotulo={x.t.replace("% ", "").replace(/^./, (m) => m.toUpperCase())} valor={pct(v)} sub={filtro ? `${v >= c ? "+" : ""}${fmt(v - c, 1)} p.p. vs. cidade (${pct(c)})` : undefined} />;
        }).slice(0, 4)}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="h-[30rem]">
          <Mapa pontos={pontos} enquadrar={`${slug}-${nivel}-${filtro}`} focar={filtro ? idsFiltro.map(String) : undefined} legenda={<Legenda titulo={`${indicador.t} (por local, em quantis)`} />} />
        </div>
        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
          <Distribuicao titulo="Gênero" rotulos={d.dims.genero} valores={s.g} total={s.total} cidade={filtro ? sCidade.g.map((v) => P(v, sCidade.total)) : null} />
          <Distribuicao titulo="Faixa etária" rotulos={d.dims.idade} valores={s.i} total={s.total} cidade={filtro ? sCidade.i.map((v) => P(v, sCidade.total)) : null} />
          <Distribuicao titulo="Escolaridade" rotulos={d.dims.escolaridade} valores={s.e} total={s.total} cidade={filtro ? sCidade.e.map((v) => P(v, sCidade.total)) : null} />
          {d.dims.raca.length > 1 && <Distribuicao titulo="Raça/cor (autodeclarada)" rotulos={d.dims.raca} valores={s.r} total={s.total} cidade={filtro ? sCidade.r.map((v) => P(v, sCidade.total)) : null} />}
          {s.d > 0 && <p className="text-xs text-slate-500">{fmt(s.d)} eleitores com deficiência declarada ({pct(P(s.d))}).</p>}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <p className="font-bold text-slate-900">Por {nivel}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Seg valor={ordem} opcoes={[["eleitores", "Mais eleitores"], ["indicador", `Maior ${indicador.t}`]]} onChange={(v) => setOrdem(v as "eleitores" | "indicador")} />
            <button type="button" onClick={exportar} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:border-primary hover:text-primary"><Download className="h-4 w-4" /> Exportar CSV</button>
          </div>
        </div>
        <div className="max-h-[32rem] overflow-auto">
          <table className="w-full min-w-[44rem] text-sm">
            <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-600">
              <tr><th className="px-4 py-2.5">{nivel === "zona" ? "Zona" : "Bairro"}</th><th className="px-4 py-2.5 text-right">Eleitores</th>{INDICADORES.map((x) => <th key={x.id} className="px-4 py-2.5 text-right">{x.t.replace("% ", "")}</th>)}</tr>
            </thead>
            <tbody>
              {tabela.map(({ u, x }) => (
                <tr key={u.chave} className={`cursor-pointer border-t border-slate-100 hover:bg-primary-50/50 ${filtro === u.chave ? "bg-primary-50" : ""}`} onClick={() => setFiltro(filtro === u.chave ? "" : u.chave)}>
                  <td className="px-4 py-2 font-medium text-slate-900">{u.rotulo}</td>
                  <td className="px-4 py-2 text-right tabular-nums">{fmt(x.total)}</td>
                  {INDICADORES.map((k) => <td key={k.id} className={`px-4 py-2 text-right tabular-nums ${k.id === ind ? "font-semibold text-primary-700" : ""}`}>{pct(x.total ? (100 * k.f(x)) / x.total : 0)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-slate-500">Fonte: TSE — perfil do eleitorado por seção eleitoral e cadastro de locais de votação. Clique numa linha para filtrar a cidade por aquele {nivel}.</p>
    </div>
  );
}

function Distribuicao({ titulo, rotulos, valores, total, cidade }: { titulo: string; rotulos: string[]; valores: number[]; total: number; cidade: number[] | null }) {
  const ps = valores.map((v) => (total ? (100 * v) / total : 0));
  const max = Math.max(...ps, ...(cidade ?? []), 1);
  return (
    <div>
      <p className="mb-1.5 font-semibold text-slate-900">{titulo}</p>
      <ul className="grid gap-1">
        {rotulos.map((r, k) => ps[k] > 0 || (cidade && cidade[k] > 0) ? (
          <li key={r} className="grid grid-cols-[9.5rem_1fr] items-center gap-2">
            <span className="truncate text-xs text-slate-600" title={r}>{r}</span>
            <span className="relative">
              <Barra valor={ps[k]} max={max} rotulo={pct(ps[k])} />
              {cidade && <span className="absolute top-[-2px] h-3 w-0.5 bg-noite" style={{ left: `${(cidade[k] / max) * 7}rem` }} title={`Cidade: ${pct(cidade[k])}`} />}
            </span>
          </li>
        ) : null)}
      </ul>
      {cidade && <p className="mt-1 text-[11px] text-slate-500">Traço escuro: média da cidade.</p>}
    </div>
  );
}
