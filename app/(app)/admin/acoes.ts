"use server";
import { revalidatePath } from "next/cache";
import { perfilAtual } from "@/lib/acesso";
import { supabaseServidor } from "@/lib/supabase/server";

export async function salvarAcesso(id: string, dados: { liberado: boolean; papel: "cliente" | "admin"; cidades: string[] | null; validade: string | null }) {
  const eu = await perfilAtual();
  if (!eu || eu.papel !== "admin") return { ok: false, erro: "Só administradores podem alterar acessos." };
  if (id === eu.id && (dados.papel !== "admin" || !dados.liberado)) return { ok: false, erro: "Você não pode remover o seu próprio acesso de administrador." };
  const sb = await supabaseServidor();
  const { error } = await sb.from("perfis").update({
    liberado: dados.liberado, papel: dados.papel,
    cidades: dados.cidades && dados.cidades.length ? dados.cidades : null,
    validade: dados.validade || null,
  }).eq("id", id);
  if (error) return { ok: false, erro: error.message };
  revalidatePath("/admin");
  return { ok: true };
}
