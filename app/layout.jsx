import "./globals.css";

export const metadata = {
  title: "Jinjiang · View 1 · Treemap",
  description:
    "Top-ranked Jinjiang novels (n=5000) split into four orientation categories — BG · BL · GL · No-CP — with tags grouped by semantic class.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Source+Serif+4:ital,wght@0,400;0,600;0,900;1,400&family=Inter+Tight:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Noto+Serif+SC:wght@400;600;900&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
