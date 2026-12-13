import "server-only";
import { redirect } from "next/navigation";
import { supabaseServidor } from "./supabase/server";

export interface Perfil {
  id: string; email: string; nome: string | null; organizacao: string | null;
  liberado: boolean; papel: "cliente" | "admin"; cidades: string[] | null; validade: string | null;
}

export const semLogin = () => process.env.NODE_ENV !== "production" && process.env.INOVAANALYTICS_DEV_SEM_LOGIN === "1";
const PERFIL_DEV: Perfil = { id: "dev", email: "dev@local", nome: "Desenvolvimento", organizacao: null, liberado: true, papel: "admin", cidades: null, validade: null };

/** Perfil do usuário logado, ou null. */
export async function perfilAtual(): Promise<Perfil | null> {
  if (semLogin()) return PERFIL_DEV;
  const sb = await supabaseServidor();
  const { data: u } = await sb.auth.getUser();
  if (!u.user) return null;
  const { data } = await sb.from("perfis").select("*").eq("id", u.user.id).maybeSingle();
  return (data as Perfil) ?? { id: u.user.id, email: u.user.email ?? "", nome: null, organizacao: null, liberado: false, papel: "cliente", cidades: [], validade: null };
}

export const vencido = (p: Perfil) => !!p.validade && new Date(p.validade + "T23:59:59-03:00") < new Date();
export const podeVer = (p: Perfil, slug: string) => p.papel === "admin" || p.cidades == null || p.cidades.includes(slug);

/** Exige login e liberação; redireciona quando falta algo. */
export async function exigirAcesso(): Promise<Perfil> {
  const p = await perfilAtual();
  if (!p) redirect("/login");
  if (!p.liberado || (p.papel !== "admin" && vencido(p))) redirect("/aguardando");
  return p;
}

export async function registrarUso(p: Perfil, cidade: string, recurso: string) {
  if (semLogin()) return;
  try {
    const sb = await supabaseServidor();
    await sb.from("acessos").insert({ usuario: p.id, cidade, recurso });
  } catch {
    /* uso é só estatística */
  }
}
