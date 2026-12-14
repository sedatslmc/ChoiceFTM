import { NextResponse, type NextRequest } from "next/server";
import { GUEST_COOKIE } from "@/lib/guest-cookie";

// Die Middleware prüft nur, ob ein Sitzungs-Cookie vorhanden ist, und leitet
// sonst zur Anmeldung um. Die eigentliche Prüfung der Sitzung und aller
// Berechtigungen erfolgt serverseitig in Layouts, Seiten und Server Actions.
const PUBLIC_PATHS = [
  "/login",
  "/registrieren",
  "/einrichtung",
  "/passwort-vergessen",
  "/ueber",
  "/datenschutz",
  "/impressum",
  "/api/health",
  "/gast",
];
/** Seiten der echten Anmeldung: Ein Gastzugang wird dort beendet, damit sie wieder die echten Daten verwenden. */
const ACCOUNT_PATHS = ["/login", "/registrieren", "/einrichtung", "/passwort-vergessen"];

const matches = (pathname: string, paths: string[]) => paths.some((p) => pathname === p || pathname.startsWith(p + "/"));

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (request.method === "GET" && request.cookies.has(GUEST_COOKIE) && matches(pathname, ACCOUNT_PATHS)) {
    const res = NextResponse.redirect(request.nextUrl);
    res.cookies.delete(GUEST_COOKIE);
    return res;
  }
  if (matches(pathname, PUBLIC_PATHS)) return NextResponse.next();

  if (!request.cookies.has("cftm_login") && !request.cookies.has(GUEST_COOKIE)) {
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
