import type { Metadata } from "next";
import { Outfit, Geist_Mono } from "next/font/google";
import "./globals.css";
import StyledJsxRegistry from "./registry";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import RouteProgressBar from "@/components/RouteProgressBar";
import NavigationHistoryTracker from "@/components/NavigationHistoryTracker";
import { ToastProvider } from "@/components/Toast";
import { AuthProvider } from "@/components/AuthProvider";
import { getSiteUrl, SITE_NAME } from "@/lib/seo";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "FiyatVer — 2026 Sıfır Araç Fiyat Listesi, Kampanyalar ve ÖTV Hesaplama",
    template: "%s",
  },
  description:
    "Türkiye'deki 42 otomobil markasının güncel sıfır araç fiyat listeleri, resmi distribütör kampanyaları, 2026 Engelli ÖTV muafiyeti, BDDK taşıt kredisi ve sahip olma maliyeti platformu.",
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: SITE_NAME,
    title: "FiyatVer — 2026 Sıfır Araç Fiyat Listesi ve Kampanya Radarı",
    description:
      "42 markanın güncel anahtar teslim sıfır araç fiyatları, resmi indirimler, ÖTV muafiyeti ve TCO hesaplama araçları.",
  },
  twitter: {
    card: "summary_large_image",
    title: "FiyatVer — 2026 Sıfır Araç Fiyat Listesi",
    description:
      "42 markanın güncel sıfır araç fiyat listeleri, resmi kampanyalar ve 2026 ÖTV/kredi hesaplayıcıları.",
  },
};

const themeScript = `
(function(){
  try {
    var t = localStorage.getItem('theme-mode');
    if (t === 'light') {
      document.documentElement.setAttribute('data-theme','light');
    } else if (t === 'dark') {
      document.documentElement.setAttribute('data-theme','dark');
    } else {
      document.documentElement.setAttribute('data-theme',
        matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'
      );
    }
  } catch(e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${outfit.variable} ${geistMono.variable}`}>
        <StyledJsxRegistry>
          <AuthProvider>
            <ToastProvider>
              <NavigationHistoryTracker />
              <RouteProgressBar />
              <Header />
              {children}
              <Footer />
            </ToastProvider>
          </AuthProvider>
        </StyledJsxRegistry>
      </body>
    </html>
  );
}
