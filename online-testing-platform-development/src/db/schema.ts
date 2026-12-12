import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** نتائج الطلاب: نخزّن الإجابات الخام فقط، وتُحسب الدرجات وقت العرض اعتماداً على الأسئلة الحالية. */
export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  studentName: text("student_name").notNull(),
  section: text("section").notNull(), // "أ" أو "ب"
  /** mcq/tf: رقم رقمي ، فراغات: مصفوفة كلمات */
  answers: jsonb("answers").$type<Record<string, number | (string | null)[]>>().notNull(),
  durationSeconds: integer("duration_seconds").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** أسئلة الاختبار (يديرها المعلم من لوحة المعلم). */
export const questions = pgTable("questions", {
  id: serial("id").primaryKey(),
  part: integer("part").notNull(),
  position: integer("position").notNull().default(0),
  kind: text("kind").notNull(), // mcq | tf | blanks
  text: text("text").notNull(),
  options: jsonb("options").$type<string[]>().notNull().default([]),
  answer: jsonb("answer").$type<number | string[]>().notNull(),
  topic: text("topic").notNull().default(""),
  points: integer("points").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** إعدادات عامة (عناوين الأقسام، علامة تهيئة الأسئلة الأولية...). */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Submission = typeof submissions.$inferSelect;
