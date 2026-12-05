import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";

// Global styles load first so component CSS modules can override shared classes like .btn.
import "./globals.css";
import AnalyticsNotice from "@/components/AnalyticsNotice";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";
import { site } from "@/content/site";
import { exclusionScript } from "@/lib/analyticsExclusion";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: `%s | ${site.name}` },
  description: site.description,
  applicationName: site.name,
  authors: [{ name: site.name, url: site.url }],
  creator: site.name,
  keywords: [
    "Aishwarya Shukla",
    "technology leader",
    "AI leader",
    "data engineering",
    "RAG",
    "LLM",
    "risk analytics",
    "portfolio analytics",
    "fintech",
    "Hong Kong",
    "freelance",
    "consultant",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "profile",
    url: "/",
    siteName: site.name,
    title: site.title,
    description: site.description,
    locale: "en_US",
    firstName: "Aishwarya",
    lastName: "Shukla",
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
  },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f4ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0d10" },
  ],
};

// Analytics only runs in production builds, so local development doesn't count as traffic.
const gaId = process.env.NODE_ENV === "production" ? process.env.NEXT_PUBLIC_GA_ID || site.googleAnalyticsId : null;

// Resolves the colour theme before first paint to avoid a flash of the wrong theme.
const themeScript = `(function(){var r=document.documentElement;try{var t=localStorage.getItem("theme");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}r.dataset.theme=t}catch(e){r.dataset.theme="light"}})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geist.variable} ${geistMono.variable} ${instrumentSerif.variable}`}
      // Lets Next.js jump (rather than smooth-scroll) on route changes, e.g. from /tools back to /#tools.
      data-scroll-behavior="smooth"
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Must run before the GA snippet: it tags the owner's own visits (?exclude-me) as internal traffic.
            It runs in development too (without GA) so the switch and its notice can be tried locally. */}
        <script dangerouslySetInnerHTML={{ __html: exclusionScript }} />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <SiteHeader />
        {children}
        <SiteFooter />
        <AnalyticsNotice />
      </body>
      {gaId && <GoogleAnalytics gaId={gaId} />}
    </html>
  );
}
