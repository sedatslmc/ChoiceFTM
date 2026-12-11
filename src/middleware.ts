import { NextResponse, type NextRequest } from "next/server";

// Die Middleware prüft nur, ob ein Sitzungs-Cookie vorhanden ist, und leitet
// sonst zur Anmeldung um. Die eigentliche Prüfung der Sitzung und aller
// Berechtigungen erfolgt serverseitig in Layouts, Seiten und Server Actions.
const PUBLIC_PATHS = ["/login", "/registrieren", "/einrichtung", "/passwort-vergessen", "/ueber", "/datenschutz", "/impressum", "/api/health"];

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) return NextResponse.next();

  if (!request.cookies.has("cftm_login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
