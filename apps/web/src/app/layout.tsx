import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Civitas Records — Research Dashboard",
  description: "Monitor and manage AI research tasks",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
