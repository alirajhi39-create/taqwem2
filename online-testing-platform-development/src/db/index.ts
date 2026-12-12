import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// عند غياب DATABASE_URL (مثلاً أثناء بناء المشروع على Vercel قبل ضبط المتغير)
// لا نرمي خطأ وقت الاستيراد؛ ensureTables() يرمي رسالة واضحة عند أول استخدام.
const databaseUrl =
  process.env.DATABASE_URL ?? "postgresql://missing:missing@127.0.0.1:5432/missing";

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

// قواعد Neon (وأي قاعدة سحابية) تتطلب اتصالاً مشفراً SSL.
const isRemote = !/(127\.0\.0\.1|localhost)/.test(databaseUrl);
const hasSslMode = /sslmode=/.test(databaseUrl);

function createPool(): Pool {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: isRemote ? 5 : 10,
    // نغلق الاتصالات الخاملة بسرعة: في بيئة serverless تُجمَّد الدالة وتنقطع الاتصالات القديمة
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 20_000,
    allowExitOnIdle: true,
    ...(isRemote && !hasSslMode ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  // بدون هذا المستمع يؤدي انقطاع اتصال خامل (شائع مع Neon) إلى إسقاط العملية بخطأ غير معالج
  pool.on("error", (err) => {
    console.error("pg pool idle client error:", err.message);
  });
  return pool;
}

export const pool = globalForDb.__arenaNextJsPostgresqlPool ?? createPool();

// نحتفظ بالـ pool عالمياً دائماً لتفادي فتح اتصالات كثيرة في بيئة Vercel.
globalForDb.__arenaNextJsPostgresqlPool = pool;

export const db = drizzle(pool);
