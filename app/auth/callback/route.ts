import { NextResponse } from "next/server";
import { supabaseServidor } from "@/lib/supabase/server";

// Confirmação de e-mail e link de nova senha do Supabase.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const code = u.searchParams.get("code");
  const volta = u.searchParams.get("volta") || "/";
  if (code) {
    const sb = await supabaseServidor();
    await sb.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(volta.startsWith("/") ? volta : "/", u.origin));
}
