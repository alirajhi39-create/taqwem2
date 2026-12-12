import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE, passwordMatches, sessionToken } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password.trim() : "";
  } catch {
    /* ignore */
  }

  if (!passwordMatches(password)) {
    // تأخير بسيط للحد من التخمين
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "الرقم السري غير صحيح" }, { status: 401 });
  }

  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: proto === "https",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return res;
}
