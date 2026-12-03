import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OceanCast AI | Marine Intelligence",
  description:
    "AI-powered marine weather forecasting, ocean wave prediction and marine safety intelligence platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}