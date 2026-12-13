import "server-only";
import { promises as fs } from "fs";
import path from "path";

export const PASTA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), "data");
export const TIPOS = ["votos-vereador", "votos-prefeito", "perfil"] as const;
export type TipoDado = (typeof TIPOS)[number];

export interface MetaCidade {
  nome: string; uf: string; cd_tse: string;
  votos?: { ano: number; locais: number; eleitores_2024: number; com_coordenadas: number };
  perfil?: { referencia: string; eleitores: number; locais: number };
}
export interface Indice { cidades: Record<string, MetaCidade>; gerado_em?: string; fonte?: string; erros?: string[] }

export async function indice(): Promise<Indice> {
  try {
    return JSON.parse(await fs.readFile(path.join(PASTA, "cidades.json"), "utf8"));
  } catch {
    return { cidades: {} };
  }
}

export async function arquivo(slug: string, tipo: TipoDado): Promise<string | null> {
  if (!/^[a-z0-9-]+$/.test(slug)) return null;
  try {
    return await fs.readFile(path.join(PASTA, "cidades", slug, `${tipo}.json`), "utf8");
  } catch {
    return null;
  }
}
