import type {Metadata} from "next";
import {Public_Sans, Roboto_Mono} from "next/font/google";
import {AppShell} from "@/app/components/AppShell";
import {StoreProvider} from "@/app/lib/StoreProvider";
import "./globals.css";

const publicSans = Public_Sans({variable: "--font-public-sans", subsets: ["latin"]});
const robotoMono = Roboto_Mono({variable: "--font-roboto-mono", subsets: ["latin"]});

export const metadata: Metadata = {
  title: "QuizCache",
  description: "Turn documents into flashcards, saved in a folder on your own computer",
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
