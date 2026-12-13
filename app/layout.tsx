import type { Metadata } from "next";
import { Inter, Amiri, Noto_Naskh_Arabic, Scheherazade_New } from "next/font/google";
import "./globals.css";
import { SettingsProvider } from "./SettingsContext";
import AnalyticsTracker from "./AnalyticsTracker";
import NetworkStatus from "./components/NetworkStatus";
import GlobalSnackbarHost from "./components/GlobalSnackbarHost";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const amiri = Amiri({ weight: ["400", "700"], subsets: ["arabic"], variable: "--font-amiri" });
const notoNaskh = Noto_Naskh_Arabic({ weight: ["400", "700"], subsets: ["arabic"], variable: "--font-trad-arabic" });
const scheherazade = Scheherazade_New({ weight: ["400", "700"], subsets: ["arabic"], variable: "--font-scheherazade" });

export const metadata: Metadata = {
  metadataBase: new URL('https://brosurmta.vercel.app'), // Ganti dengan URL asli nantinya
  title: {
    template: "%s | Brosur MTA Digital",
    default: "Brosur MTA Digital | Arsip Kajian Ahad Pagi",
  },
  description: "Arsip lengkap Brosur Ahad Pagi MTA (Majlis Tafsir Al-Qur'an). Cari dalil, hadits, dan penjelasan tentang zakat, sholat, ibadah, dan muamalah menurut Brosur MTA.",
  keywords: ["brosur mta", "kajian mta", "ahad pagi mta", "majlis tafsir al quran", "referensi brosur mta", "zakat mta", "sholat mta"],
  openGraph: {
    title: "Brosur MTA Digital | Arsip Kajian Ahad Pagi",
    description: "Arsip referensi kajian Ahad Pagi MTA. Temukan kumpulan dalil dan penjelasan lengkap di sini.",
    type: "website",
    locale: "id_ID",
  },
  icons: {
    icon: [
      { url: '/favicon.ico' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/images/logo_pustaka.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Hanya Light Mode
  return (
    <html
      lang="id"
      className={`${inter.variable} h-full print:h-auto antialiased`}
      suppressHydrationWarning
    >
      <body className={`min-h-full print:min-h-0 print:h-auto flex flex-col font-sans bg-zinc-50 text-zinc-900 ${amiri.variable} ${notoNaskh.variable} ${scheherazade.variable}`} suppressHydrationWarning>
        <AnalyticsTracker />
        <NetworkStatus />
        <GlobalSnackbarHost />
        <SettingsProvider>
          {children}
        </SettingsProvider>
      </body>
    </html>
  );
}
