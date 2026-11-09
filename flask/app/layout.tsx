import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Flask — Video Review Workspace",
  description: "Video review and collaboration for teams and agents.",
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
