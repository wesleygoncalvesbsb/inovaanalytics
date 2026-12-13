import "server-only";
import { NextResponse } from "next/server";
import { perfilAtual, podeVer, registrarUso, vencido } from "./acesso";

/** Devolve uma resposta de erro se o usuário não pode ver a cidade; senão, registra o uso e devolve null. */
export async function exigirAcessoApi(slug: string, recurso: string) {
  const p = await perfilAtual();
  if (!p) return NextResponse.json({ erro: "login necessário" }, { status: 401 });
  if (!p.liberado || (p.papel !== "admin" && vencido(p))) return NextResponse.json({ erro: "acesso não liberado" }, { status: 403 });
  if (!podeVer(p, slug)) return NextResponse.json({ erro: "cidade não incluída no seu acesso" }, { status: 403 });
  await registrarUso(p, slug, recurso);
  return null;
}
