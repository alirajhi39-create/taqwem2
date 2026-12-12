import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/cairo";
import "./globals.css";

export const metadata: Metadata = {
  title: "اختبار دراسات إسلامية – الصف الثالث | مدرسة العروس الابتدائية",
  description: "اختبار إلكتروني في مادة الدراسات الإسلامية للصف الثالث الابتدائي مع لوحة تحليل للمعلم.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f766e",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="antialiased">{children}</body>
    </html>
  );
}
