import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CleanTake Cloud",
  description: "Organization brand vault, versioned product storyboards, managed narration, and 4K PR videos.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: "#f6f6f4", color: "#191918", fontFamily: "Inter, -apple-system, BlinkMacSystemFont, sans-serif", WebkitFontSmoothing: "antialiased" }}>
        {children}
      </body>
    </html>
  );
}
