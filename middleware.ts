import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

/**
 * Lightweight gate: presence of the Better Auth session cookie. The full
 * session is re-validated in server components/actions via `getSession()`.
 * Edge middleware avoids importing the DB driver.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const hasCookie = !!getSessionCookie(req);

  if (pathname.startsWith("/app")) {
    if (!hasCookie) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("from", pathname);
      return NextResponse.redirect(url);
    }
  }

  if (pathname === "/login" && hasCookie) {
    const url = req.nextUrl.clone();
    url.pathname = "/app/queue";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/login"],
};
