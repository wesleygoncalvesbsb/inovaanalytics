import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLICAS = ["/login", "/auth", "/aguardando"];
const semLogin = () => process.env.NODE_ENV !== "production" && process.env.INOVAANALYTICS_DEV_SEM_LOGIN === "1";

export async function middleware(req: NextRequest) {
  if (semLogin()) return NextResponse.next();
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        lista.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data } = await sb.auth.getUser();
  const p = req.nextUrl.pathname;
  if (!data.user && !PUBLICAS.some((x) => p.startsWith(x))) {
    if (p.startsWith("/api/")) return NextResponse.json({ erro: "login necessário" }, { status: 401 });
    const u = req.nextUrl.clone();
    u.pathname = "/login";
    u.search = p === "/" ? "" : `?volta=${encodeURIComponent(p)}`;
    return NextResponse.redirect(u);
  }
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:png|jpg|svg|webp)$).*)"] };
