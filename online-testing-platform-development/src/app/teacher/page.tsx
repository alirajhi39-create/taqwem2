import type { Metadata } from "next";
import TeacherApp from "@/components/teacher/TeacherApp";

export const metadata: Metadata = {
  title: "لوحة المعلم | اختبار الدراسات الإسلامية",
  robots: { index: false, follow: false },
};

export default function TeacherPage() {
  return <TeacherApp />;
}
