import type { Metadata } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Providers } from "@/components/providers";
import AuthGuard from "@/components/auth-guard";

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
          <AuthGuard>
            {children}
          </AuthGuard>
        </Providers>
        <Toaster />
      </body>
    </html>
  );
}
