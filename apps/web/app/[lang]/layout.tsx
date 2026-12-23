import { SUPPORTED_LOCALES, getDictionary, isLocale } from "@twinme/shared";
import type { Metadata } from "next";
import { Fraunces, Geist, Geist_Mono } from "next/font/google";
import { notFound } from "next/navigation";
import { I18nProvider } from "@/components/i18n-provider";
// Pretendard (bundled locally, split by unicode range): Korean UI type without remote font downloads.
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "../globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "vietnamese"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "vietnamese"] });
const fraunces = Fraunces({ variable: "--font-fraunces", subsets: ["latin", "vietnamese"], axes: ["SOFT", "opsz"] });


export function generateStaticParams() {
  return SUPPORTED_LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: "TwinMe",
    description: getDictionary(lang).meta.description,
    alternates: { languages: Object.fromEntries(SUPPORTED_LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const fonts = [geistSans, geistMono, fraunces].map((f) => f.variable).join(" ");
  return (
    <html lang={lang} className={`${fonts} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        <I18nProvider lang={lang} t={getDictionary(lang)}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
