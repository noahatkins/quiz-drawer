import type {Metadata} from "next";
import {Public_Sans, Roboto_Mono} from "next/font/google";
import {AppShell} from "@/app/components/AppShell";
import {StoreProvider} from "@/app/lib/StoreProvider";
import "./globals.css";

const publicSans = Public_Sans({variable: "--font-public-sans", subsets: ["latin"]});
const robotoMono = Roboto_Mono({variable: "--font-roboto-mono", subsets: ["latin"]});

export const metadata: Metadata = {
  title: "Quiz Drawer",
  description: "An open source, private study tool connected to your AI agent. Ask it for flashcards, get quizzed, and keep every card in a folder on your computer.",
  openGraph: {title: "Quiz Drawer", description: "The open source, private study tool connected to your AI agent", images: [{url: "/api/og", width: 1200, height: 630}]},
  twitter: {card: "summary_large_image"},
};

// Applies the saved theme before the first paint.
const themeScript = `try{if(localStorage.getItem("theme")==="dark")document.documentElement.setAttribute("data-theme","dark")}catch{}`;

export default function RootLayout({children}: Readonly<{children: React.ReactNode}>) {
  return (
    <html lang="en" className={`${publicSans.variable} ${robotoMono.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{__html: themeScript}} />
        <StoreProvider>
          <AppShell>{children}</AppShell>
        </StoreProvider>
      </body>
    </html>
  );
}
