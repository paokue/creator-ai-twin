import type { Metadata } from "next";
import { AdminI18nProvider } from "@/components/i18n";
import { getI18n } from "@/lib/admin";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: { default: t.brand, template: `%s · ${t.brand}` }, robots: { index: false, follow: false } };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { lang, t, base } = await getI18n();
  return (
    <html lang={lang} className="h-full antialiased">
      <body className="min-h-full font-sans text-[15px]">
        <AdminI18nProvider value={{ lang, t, cancel: base.common.cancel, signOut: base.common.signOut }}>{children}</AdminI18nProvider>
      </body>
    </html>
  );
}
