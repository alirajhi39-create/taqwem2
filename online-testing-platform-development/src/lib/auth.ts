import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "teacher_session";
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12 ساعة

/** الرقم السري للمعلم. يمكن تغييره عبر متغير البيئة TEACHER_PASSWORD. */
export function teacherPassword(): string {
  return process.env.TEACHER_PASSWORD || "139613";
}

function sessionSecret(): string {
  return process.env.SESSION_SECRET || `exam-secret::${teacherPassword()}::${process.env.DATABASE_URL ?? ""}`;
}

export function sessionToken(): string {
  return createHmac("sha256", sessionSecret()).update("teacher-session-v1").digest("hex");
}

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

export function passwordMatches(input: string): boolean {
  const hash = (s: string) => createHmac("sha256", "pw-check").update(s).digest("hex");
  return safeEqual(hash(input), hash(teacherPassword()));
}

export async function isTeacherAuthed(): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return false;
  return safeEqual(token, sessionToken());
}
