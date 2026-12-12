import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// عند غياب DATABASE_URL (مثلاً أثناء بناء المشروع على Vercel قبل ضبط المتغير)
// لا نرمي خطأ وقت الاستيراد؛ سيفشل أول استعلام فقط مع رسالة واضحة في السجل.
const databaseUrl =
  process.env.DATABASE_URL ??
  (() => {
    console.warn("DATABASE_URL is not set — database queries will fail until it is configured.");
    return "postgresql://missing:missing@127.0.0.1:5432/missing";
  })();

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

// قواعد Neon (وأي قاعدة سحابية) تتطلب اتصالاً مشفراً SSL.
const isRemote = !/(127\.0\.0\.1|localhost)/.test(databaseUrl);
const hasSslMode = /sslmode=/.test(databaseUrl);

export const pool =
  globalForDb.__arenaNextJsPostgresqlPool ??
  new Pool({
    connectionString: databaseUrl,
    max: isRemote ? 5 : 10,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
    ...(isRemote && !hasSslMode ? { ssl: { rejectUnauthorized: false } } : {}),
  });

// نحتفظ بالـ pool عالمياً دائماً لتفادي فتح اتصالات كثيرة في بيئة Vercel.
globalForDb.__arenaNextJsPostgresqlPool = pool;

export const db = drizzle(pool);
