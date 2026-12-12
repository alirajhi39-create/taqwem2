import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import type { ExamInfo, ExamSettings } from "@/lib/exam";

/** الاختبارات (مادة/صف لكل اختبار) — لكل اختبار أسئلته ونتائجه ورابطه /e/[slug] */
export const exams = pgTable("exams", {
  id: serial("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  info: jsonb("info").$type<ExamInfo>().notNull(),
  settings: jsonb("settings").$type<ExamSettings>().notNull(),
  partTitles: jsonb("part_titles").$type<Record<string, string>>().notNull().default({}),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** نتائج الطلاب: نخزّن الإجابات الخام فقط، وتُحسب الدرجات وقت العرض اعتماداً على الأسئلة الحالية. */
export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  examId: integer("exam_id").notNull(),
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
  examId: integer("exam_id").notNull(),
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
