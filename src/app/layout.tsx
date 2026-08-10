import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "سامانه مدیریت برنامه‌ها و پروژه‌های سازمان",
  description: "سیستم یکپارچه مدیریت پروژه و عملکرد سازمانی",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body className="antialiased bg-background text-foreground font-sans">
        <Providers>
          {children}
        </Providers>
        <Toaster />
      </body>
    </html>
  );
}
