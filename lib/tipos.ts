// Formato dos arquivos gerados por pipeline/extract.py (listas posicionais, para ficarem leves).

/** [zona, nº do local, nome, endereço, bairro, lat, lon, eleitores, seções] */
export type Local = [number, number, string, string, string, number | null, number | null, number, number];
/** [local, votos] */
export type Par = [number, number];
/** [número, nome de urna, partido, votos, situação, pares] */
export type Candidato = [number, string, string, number, string, Par[]];

export interface Turno {
  candidatos: Candidato[];
  /** [partido, votos, pares] — votos de legenda (vereador) */
  legendas: [string, number, Par[]][];
  validos_local: number[];
  brancos_local: number[];
  nulos_local: number[];
}
export interface ArquivoVotos { cidade: string; cargo: "vereador" | "prefeito"; ano: number; locais: Local[]; turnos: Record<string, Turno> }

/** por local: [gênero[], idade[], escolaridade[], raça/cor[], eleitores com deficiência] */
export type PerfilLocal = [number[], number[], number[], number[], number];
export interface ArquivoPerfil {
  cidade: string; referencia: string; locais: Local[];
  dims: { genero: string[]; idade: string[]; escolaridade: string[]; raca: string[] };
  local: PerfilLocal[];
}

export const L = { zona: 0, nr: 1, nome: 2, end: 3, bairro: 4, lat: 5, lon: 6, eleitores: 7, secoes: 8 } as const;
export type Nivel = "local" | "bairro" | "zona";

/** Unidade geográfica agregada (local, bairro ou zona). */
export interface Unidade { chave: string; rotulo: string; sub: string; locais: number[]; lat: number | null; lon: number | null; eleitores: number }

export function unidades(locais: Local[], nivel: Nivel): Unidade[] {
  if (nivel === "local") {
    return locais.map((l, i) => ({ chave: String(i), rotulo: l[2], sub: [l[4], `Zona ${l[0]}`].filter(Boolean).join(" · "), locais: [i], lat: l[5], lon: l[6], eleitores: l[7] }));
  }
  const m = new Map<string, number[]>();
  locais.forEach((l, i) => {
    const k = nivel === "zona" ? String(l[0]) : l[4] || "Bairro não informado";
    (m.get(k) ?? m.set(k, []).get(k)!).push(i);
  });
  return [...m.entries()].map(([k, ids]) => {
    const com = ids.filter((i) => locais[i][5] != null && locais[i][6] != null);
    const pesos = com.map((i) => locais[i][7] || 1);
    const tp = pesos.reduce((a, b) => a + b, 0) || 1;
    const lat = com.length ? com.reduce((s, i, j) => s + (locais[i][5] as number) * pesos[j], 0) / tp : null;
    const lon = com.length ? com.reduce((s, i, j) => s + (locais[i][6] as number) * pesos[j], 0) / tp : null;
    const bairros = nivel === "zona" ? [...new Set(ids.map((i) => locais[i][4]).filter(Boolean))] : [];
    return {
      chave: k, rotulo: nivel === "zona" ? `Zona ${k}` : k,
      sub: nivel === "zona" ? `${bairros.slice(0, 3).join(", ")}${bairros.length > 3 ? "…" : ""}` : `${ids.length} ${ids.length === 1 ? "local" : "locais"}`,
      locais: ids, lat, lon, eleitores: ids.reduce((s, i) => s + locais[i][7], 0),
    };
  });
}

export const fmt = (n: number | null | undefined, casas = 0) => (n == null || !isFinite(n) ? "—" : n.toLocaleString("pt-BR", { maximumFractionDigits: casas, minimumFractionDigits: casas }));
export const pct = (n: number | null | undefined, casas = 1) => (n == null || !isFinite(n) ? "—" : `${fmt(n, casas)}%`);

export function baixarCsv(nome: string, linhas: (string | number)[][]) {
  const csv = "﻿" + linhas.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(";")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Escala sequencial (um tom, claro → escuro) para valores de 0 a 1. */
export const RAMPA = ["#dbe6ff", "#a9c2ff", "#6f97ff", "#336cf2", "#0049db", "#00309a"];
export const corRampa = (t: number) => RAMPA[Math.max(0, Math.min(RAMPA.length - 1, Math.floor(t * RAMPA.length)))];
