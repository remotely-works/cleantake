import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "clean_video — Video Editor",
  description: "Edit and review videos with Clippy.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/marketing.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
