"use client";
// Mapa de votos: onde cada candidato (ou partido) teve votos em 2024, por local de votação, bairro ou zona.
// "Força" = votos do candidato ÷ votos válidos do lugar (para o cargo), mostra onde ele pesou mais.
import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Search, X, MapPin, Trophy, Target, Layers } from "lucide-react";
import { type ArquivoVotos, type Nivel, type Unidade, unidades, fmt, pct, baixarCsv, corRampa, RAMPA } from "@/lib/tipos";
import type { Ponto } from "./Mapa";

const Mapa = dynamic(() => import("./Mapa"), { ssr: false, loading: () => <div className="h-full min-h-[22rem] animate-pulse rounded-2xl bg-slate-100" /> });

type Cargo = "vereador" | "prefeito";
type Alvo = { tipo: "candidato"; nr: number } | { tipo: "partido"; sigla: string };

function useArquivo(slug: string, cargo: Cargo) {
  const [estado, setEstado] = useState<{ cargo: Cargo; dados: ArquivoVotos | null; erro: string | null } | null>(null);
  useEffect(() => {
    let vivo = true;
    setEstado(null);
    fetch(`/api/dados/${slug}/votos-${cargo}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(r.status === 404 ? "Dados ainda não disponíveis para esta cidade." : `Erro ${r.status}`)))
      .then((d) => vivo && setEstado({ cargo, dados: d, erro: null }))
      .catch((e) => vivo && setEstado({ cargo, dados: null, erro: String(e) }));
    return () => { vivo = false; };
  }, [slug, cargo]);
  return estado?.cargo === cargo ? estado : null;
}

export default function MapaVotos({ slug, nomeCidade }: { slug: string; nomeCidade: string }) {
  const [cargo, setCargo] = useState<Cargo>("vereador");
  const [turno, setTurno] = useState("1");
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  const [nivel, setNivel] = useState<Nivel>("bairro");
  const [metrica, setMetrica] = useState<"votos" | "forca">("votos");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [todos, setTodos] = useState(false);
  const arq = useArquivo(slug, cargo);
  const d = arq?.dados ?? null;
  const t = d?.turnos[turno] ?? d?.turnos["1"] ?? null;

  useEffect(() => { setTurno("1"); setAlvo(null); setSel(null); }, [cargo, slug]);
  useEffect(() => { if (t && !alvo && t.candidatos[0]) setAlvo({ tipo: "candidato", nr: t.candidatos[0][0] }); }, [t, alvo]);

  const partidos = useMemo(() => {
    if (!t) return [] as { sigla: string; votos: number }[];
    const m = new Map<string, number>();
    t.candidatos.filter((c) => !anulado(c)).forEach((c) => m.set(c[2], (m.get(c[2]) ?? 0) + c[3]));
    t.legendas.forEach(([p, v]) => m.set(p, (m.get(p) ?? 0) + v));
    return [...m.entries()].map(([sigla, votos]) => ({ sigla, votos })).sort((a, b) => b.votos - a.votos);
  }, [t]);

  const n = d?.locais.length ?? 0;
  const porLocal = useMemo(() => {
    const v = new Array<number>(n).fill(0);
    if (!t || !alvo) return v;
    if (alvo.tipo === "candidato") {
      t.candidatos.find((c) => c[0] === alvo.nr)?.[5].forEach(([l, q]) => (v[l] += q));
    } else {
      t.candidatos.filter((c) => c[2] === alvo.sigla && !anulado(c)).forEach((c) => c[5].forEach(([l, q]) => (v[l] += q)));
      t.legendas.find((x) => x[0] === alvo.sigla)?.[2].forEach(([l, q]) => (v[l] += q));
    }
    return v;
  }, [t, alvo, n]);

  const unid = useMemo(() => (d ? unidades(d.locais, nivel) : []), [d, nivel]);
  const linhas = useMemo(() => {
    if (!t) return [];
    return unid.map((u) => {
      const votos = u.locais.reduce((s, i) => s + porLocal[i], 0);
      const validos = u.locais.reduce((s, i) => s + (t.validos_local[i] ?? 0), 0);
      return { u, votos, validos, forca: validos ? (100 * votos) / validos : 0 };
    }).sort((a, b) => b.votos - a.votos || b.forca - a.forca);
  }, [unid, porLocal, t]);

  const total = porLocal.reduce((a, b) => a + b, 0);
  const comVoto = porLocal.filter((x) => x > 0).length;
  const top10 = [...porLocal].sort((a, b) => b - a).slice(0, 10).reduce((a, b) => a + b, 0);
  const validosCidade = t ? t.validos_local.reduce((a, b) => a + b, 0) : 0;
  const cand = alvo?.tipo === "candidato" ? t?.candidatos.find((c) => c[0] === alvo.nr) : null;
  const posicao = cand && t ? t.candidatos.findIndex((c) => c[0] === cand[0]) + 1 : null;
  const melhor = linhas[0];
  const maisForte = [...linhas].filter((x) => x.validos >= 200).sort((a, b) => b.forca - a.forca)[0];

  const pontos: Ponto[] = useMemo(() => {
    const maxV = Math.max(1, ...linhas.map((x) => x.votos));
    const maxF = Math.max(0.01, ...linhas.map((x) => x.forca));
    const base = nivel === "local" ? 3 : 6, esc = nivel === "local" ? 16 : 26;
    return linhas.filter((x) => x.u.lat != null && x.u.lon != null).map((x) => {
      const v = metrica === "votos" ? x.votos / maxV : x.forca / maxF;
      return {
        chave: x.u.chave, lat: x.u.lat!, lon: x.u.lon!,
        raio: x.votos ? base + esc * Math.sqrt(metrica === "votos" ? x.votos / maxV : x.forca / maxF) : 2.5,
        cor: x.votos ? corRampa(v * 0.999) : "#cbd5e1",
        dica: `<strong>${esc_(x.u.rotulo)}</strong><br>${esc_(x.u.sub)}<br>${fmt(x.votos)} votos · força ${pct(x.forca)}`,
      };
    });
  }, [linhas, metrica, nivel]);

  const detalhe = useMemo(() => {
    if (!sel || !t) return null;
    const u = unid.find((x) => x.chave === sel);
    if (!u) return null;
    const conj = new Set(u.locais);
    const soma = (pares: [number, number][]) => pares.reduce((s, [l, q]) => (conj.has(l) ? s + q : s), 0);
    const ranking = t.candidatos.map((c) => ({ c, v: soma(c[5]) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 10);
    const validos = u.locais.reduce((s, i) => s + (t.validos_local[i] ?? 0), 0);
    const brancos = u.locais.reduce((s, i) => s + (t.brancos_local[i] ?? 0), 0);
    const nulos = u.locais.reduce((s, i) => s + (t.nulos_local[i] ?? 0), 0);
    return { u, ranking, validos, brancos, nulos };
  }, [sel, t, unid]);

  const sugestoes = useMemo(() => {
    if (!t) return [];
    const q = busca.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
    const cs = t.candidatos.filter((c) => !q || `${c[0]} ${c[1]} ${c[2]}`.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(q)).slice(0, 40);
    const ps = cargo === "vereador" ? partidos.filter((p) => !q || p.sigla.toLowerCase().includes(q)).slice(0, 8) : [];
    return [...ps.map((p) => ({ tipo: "partido" as const, p })), ...cs.map((c) => ({ tipo: "candidato" as const, c }))];
  }, [t, busca, partidos, cargo]);

  const nomeAlvo = alvo?.tipo === "partido" ? `${alvo.sigla} (partido ou federação)` : cand ? `${cand[1]} (${cand[2]}) · ${cand[0]}` : "";

  function exportar() {
    if (!d) return;
    const cab = nivel === "local" ? ["Zona", "Local", "Bairro", "Endereço"] : [nivel === "zona" ? "Zona" : "Bairro", "Locais"];
    baixarCsv(`inovaanalytics-${slug}-${cargo}-${alvo?.tipo === "partido" ? alvo.sigla : alvo?.nr}-${nivel}.csv`, [
      [`${nomeAlvo} — ${cargo} ${cargo === "prefeito" ? turno + "º turno " : ""}2024 — ${nomeCidade}`], [],
      [...cab, "Votos", "% dos votos do candidato", "Votos válidos no lugar", "Força (%)", "Eleitores"],
      ...linhas.map((x) => {
        const l = d.locais[x.u.locais[0]];
        const id = nivel === "local" ? [l[0], l[2], l[4], l[3]] : [x.u.rotulo, x.u.locais.length];
        return [...id, x.votos, total ? ((100 * x.votos) / total).toFixed(2).replace(".", ",") : 0, x.validos, x.forca.toFixed(2).replace(".", ","), x.u.eleitores];
      }),
    ]);
  }

  if (!arq) return <Carregando />;
  if (arq.erro || !d || !t) return <Aviso texto={arq.erro ?? "Sem dados."} />;
  const visiveis = todos ? linhas : linhas.slice(0, 15);

  return (
    <div className="grid gap-5">
      {/* Controles */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:grid-cols-[auto_1fr_auto_auto] lg:items-end">
        <Grupo rotulo="Cargo">
          <Seg valor={cargo} opcoes={[["vereador", "Vereador"], ["prefeito", "Prefeito"]]} onChange={(v) => setCargo(v as Cargo)} />
        </Grupo>
        <div className="relative">
          <label htmlFor="busca-alvo" className="mb-1 block text-xs font-semibold text-slate-600">Candidato{cargo === "vereador" ? " ou partido" : ""}</label>
          <div className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <Search className="h-4 w-4 text-slate-500" aria-hidden />
            <input id="busca-alvo" className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-slate-500" placeholder={nomeAlvo || "Nome, número ou partido"}
              value={busca} onChange={(e) => { setBusca(e.target.value); setAberto(true); }} onFocus={() => setAberto(true)} onBlur={() => setTimeout(() => setAberto(false), 150)} autoComplete="off" role="combobox" aria-expanded={aberto} aria-controls="lista-alvo" />
            {busca && <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca"><X className="h-4 w-4 text-slate-500" /></button>}
          </div>
          {aberto && (
            <ul id="lista-alvo" role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
              {sugestoes.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">Nada encontrado.</li>}
              {sugestoes.map((s) => s.tipo === "partido" ? (
                <li key={"p" + s.p.sigla} role="option" aria-selected={false}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-primary-50" onMouseDown={() => { setAlvo({ tipo: "partido", sigla: s.p.sigla }); setBusca(""); setSel(null); }}>
                    <span><span className="mr-2 rounded bg-slate-900 px-1.5 py-0.5 text-[10px] font-bold text-white">PARTIDO</span>{s.p.sigla}</span>
                    <span className="tabular-nums text-slate-500">{fmt(s.p.votos)}</span>
                  </button>
                </li>
              ) : (
                <li key={s.c[0]} role="option" aria-selected={alvo?.tipo === "candidato" && alvo.nr === s.c[0]}>
                  <button type="button" className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-primary-50" onMouseDown={() => { setAlvo({ tipo: "candidato", nr: s.c[0] }); setBusca(""); setSel(null); }}>
                    <span className="min-w-0"><span className="font-semibold">{s.c[1]}</span> <span className="text-slate-500">{s.c[2]} · {s.c[0]}</span>{/eleito/i.test(s.c[4]) && !/n[ãa]o eleito/i.test(s.c[4]) && <span className="ml-2 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">ELEITO</span>}</span>
                    <span className="tabular-nums text-slate-500">{fmt(s.c[3])}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Grupo rotulo="Agrupar por">
          <Seg valor={nivel} opcoes={[["local", "Local"], ["bairro", "Bairro"], ["zona", "Zona"]]} onChange={(v) => { setNivel(v as Nivel); setSel(null); }} />
        </Grupo>
        <Grupo rotulo="Mapa mostra">
          <Seg valor={metrica} opcoes={[["votos", "Votos"], ["forca", "Força"]]} onChange={(v) => setMetrica(v as "votos" | "forca")} />
        </Grupo>
        {cargo === "prefeito" && Object.keys(d.turnos).length > 1 && (
          <Grupo rotulo="Turno"><Seg valor={turno} opcoes={Object.keys(d.turnos).map((k) => [k, `${k}º turno`])} onChange={(v) => { setTurno(v); setAlvo(null); setSel(null); }} /></Grupo>
        )}
      </div>

      {/* Resumo */}
      <div>
        <h2 className="text-xl font-bold text-slate-900">{nomeAlvo}</h2>
        <p className="text-sm text-slate-600">{cand ? `${cand[4] || "Situação não informada"} · ${posicao}º mais votado para ${cargo} em ${nomeCidade}` : `Soma dos candidatos e dos votos de legenda · ${cargo} em ${nomeCidade}`}{cargo === "prefeito" ? ` · ${turno}º turno` : ""} · 2024</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card icone={<Trophy className="h-4 w-4" />} rotulo="Votos" valor={fmt(total)} sub={`${pct(validosCidade ? (100 * total) / validosCidade : 0, 2)} dos votos válidos`} destaque />
        <Card icone={<MapPin className="h-4 w-4" />} rotulo="Locais com voto" valor={`${fmt(comVoto)} de ${fmt(n)}`} sub={pct(n ? (100 * comVoto) / n : 0, 0) + " dos locais da cidade"} />
        <Card icone={<Target className="h-4 w-4" />} rotulo="Concentração" valor={pct(total ? (100 * top10) / total : 0, 0)} sub="dos votos nos 10 melhores locais" />
        <Card icone={<Layers className="h-4 w-4" />} rotulo={`${nivel === "local" ? "Local" : nivel === "zona" ? "Zona" : "Bairro"} com mais força`} valor={maisForte?.u.rotulo ?? "—"} sub={maisForte ? `força ${pct(maisForte.forca)} · ${fmt(maisForte.votos)} votos` : ""} />
      </div>

      {/* Mapa + detalhe */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="h-[30rem]">
          <Mapa pontos={pontos} enquadrar={`${slug}-${nivel}`} selecionado={sel} onSelecionar={setSel}
            legenda={<Legenda titulo={metrica === "votos" ? "Votos (tamanho e cor)" : "Força: % dos votos válidos do lugar"} />} />
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          {detalhe ? (
            <>
              <div className="mb-3 flex items-start justify-between gap-2">
                <div><p className="font-bold text-slate-900">{detalhe.u.rotulo}</p><p className="text-xs text-slate-500">{detalhe.u.sub} · {fmt(detalhe.u.eleitores)} eleitores</p></div>
                <button type="button" onClick={() => setSel(null)} aria-label="Fechar detalhe" className="rounded-lg p-1 hover:bg-slate-100"><X className="h-4 w-4" /></button>
              </div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Mais votados aqui · {cargo}</p>
              <ol className="grid gap-1.5 text-sm">
                {detalhe.ranking.map((x, i) => (
                  <li key={x.c[0]}>
                    <button type="button" className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 text-left hover:bg-primary-50" onClick={() => setAlvo({ tipo: "candidato", nr: x.c[0] })}>
                      <span className="w-5 text-right text-xs text-slate-500">{i + 1}</span>
                      <span className="min-w-0 flex-1 truncate"><span className={alvo?.tipo === "candidato" && alvo.nr === x.c[0] ? "font-bold text-primary" : "font-medium"}>{x.c[1]}</span> <span className="text-slate-500">{x.c[2]}</span></span>
                      <span className="tabular-nums text-slate-700">{fmt(x.v)}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <p className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500">Válidos {fmt(detalhe.validos)} · brancos {fmt(detalhe.brancos)} · nulos {fmt(detalhe.nulos)}</p>
            </>
          ) : (
            <div className="grid h-full place-items-center text-center text-sm text-slate-500">
              <div><MapPin className="mx-auto mb-2 h-6 w-6 text-slate-400" />Clique em um ponto do mapa ou numa linha da tabela para ver quem foi mais votado ali.
                {melhor && <p className="mt-3 text-slate-700">Onde {alvo?.tipo === "partido" ? "o partido" : "o candidato"} teve mais votos: <strong>{melhor.u.rotulo}</strong> ({fmt(melhor.votos)}).</p>}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabela */}
      <div className="rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <p className="font-bold text-slate-900">Ranking por {nivel === "local" ? "local de votação" : nivel}</p>
          <button type="button" onClick={exportar} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:border-primary hover:text-primary"><Download className="h-4 w-4" /> Exportar CSV</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wider text-slate-600">
              <tr><th className="px-4 py-2.5">{nivel === "local" ? "Local" : nivel === "zona" ? "Zona" : "Bairro"}</th><th className="px-4 py-2.5 text-right">Votos</th><th className="px-4 py-2.5 text-right">% do total</th><th className="px-4 py-2.5">Força no lugar</th><th className="px-4 py-2.5 text-right">Eleitores</th></tr>
            </thead>
            <tbody>
              {visiveis.map((x) => (
                <tr key={x.u.chave} className={`cursor-pointer border-t border-slate-100 hover:bg-primary-50/50 ${sel === x.u.chave ? "bg-primary-50" : ""}`} onClick={() => setSel(x.u.chave)}>
                  <td className="px-4 py-2.5"><span className="font-medium text-slate-900">{x.u.rotulo}</span><span className="block text-xs text-slate-500">{x.u.sub}</span></td>
                  <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{fmt(x.votos)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{pct(total ? (100 * x.votos) / total : 0)}</td>
                  <td className="px-4 py-2.5"><Barra valor={x.forca} max={Math.max(...linhas.map((y) => y.forca), 0.01)} rotulo={pct(x.forca)} /></td>
                  <td className="px-4 py-2.5 text-right tabular-nums text-slate-600">{fmt(x.u.eleitores)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {linhas.length > 15 && (
          <button type="button" onClick={() => setTodos(!todos)} className="w-full border-t border-slate-200 py-2.5 text-sm font-semibold text-primary hover:bg-slate-50">{todos ? "Mostrar só os 15 primeiros" : `Ver todos (${linhas.length})`}</button>
        )}
      </div>
      <p className="text-xs text-slate-500">Fonte: TSE — votação por seção eleitoral, Eleições Municipais 2024, e cadastro de locais de votação. "Força" é a parte dos votos válidos para {cargo} naquele lugar que foi para {alvo?.tipo === "partido" ? "o partido" : "o candidato"}. Locais sem coordenadas não aparecem no mapa, mas entram na tabela.</p>
    </div>
  );
}

const anulado = (c: { 4: string }) => /votos anulados/i.test(c[4]);
const esc_ = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

export function Seg({ valor, opcoes, onChange }: { valor: string; opcoes: string[][]; onChange: (v: string) => void }) {
  return (
    <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-0.5" role="radiogroup">
      {opcoes.map(([v, r]) => (
        <button key={v} type="button" role="radio" aria-checked={valor === v} onClick={() => onChange(v)}
          className={`whitespace-nowrap rounded-[10px] px-3 py-1.5 text-sm font-semibold transition ${valor === v ? "bg-primary text-white shadow" : "text-slate-700 hover:text-slate-900"}`}>{r}</button>
      ))}
    </div>
  );
}
export function Grupo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <div><span className="mb-1 block text-xs font-semibold text-slate-600">{rotulo}</span>{children}</div>;
}
export function Card({ rotulo, valor, sub, icone, destaque }: { rotulo: string; valor: string; sub?: string; icone?: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border p-4 ${destaque ? "border-primary bg-primary text-white" : "border-slate-200 bg-white text-slate-900"}`}>
      <p className={`flex items-center gap-1.5 text-xs font-semibold ${destaque ? "text-white/85" : "text-slate-500"}`}>{icone}{rotulo}</p>
      <p className="mt-1 truncate text-2xl font-bold leading-tight" title={valor}>{valor}</p>
      {sub && <p className={`mt-0.5 text-xs ${destaque ? "text-white/85" : "text-slate-500"}`}>{sub}</p>}
    </div>
  );
}
export function Barra({ valor, max, rotulo }: { valor: number; max: number; rotulo: string }) {
  return (
    <span className="flex items-center gap-2">
      <span className="relative block h-2 w-28 overflow-hidden rounded-full bg-slate-100" aria-hidden><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (100 * valor) / max)}%`, background: corRampa(valor / max * 0.999) }} /></span>
      <span className="tabular-nums text-slate-700">{rotulo}</span>
    </span>
  );
}
export function Legenda({ titulo }: { titulo: string }) {
  return (
    <div>
      <p className="mb-1 font-semibold">{titulo}</p>
      <div className="flex items-center gap-1"><span>menos</span>{RAMPA.map((c) => <span key={c} className="h-2.5 w-5 rounded-sm" style={{ background: c }} />)}<span>mais</span></div>
    </div>
  );
}
export function Carregando() {
  return <div className="grid gap-4"><div className="h-20 animate-pulse rounded-2xl bg-slate-100" /><div className="h-[30rem] animate-pulse rounded-2xl bg-slate-100" /></div>;
}
export function Aviso({ texto }: { texto: string }) {
  return <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">{texto}</div>;
}
