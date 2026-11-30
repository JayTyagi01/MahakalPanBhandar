import type { Metadata } from "next";
import { SiteFooter, SiteHeader, StorefrontProvider } from "@/components/storefront";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Mahakal Pan Bhandar",
    template: "%s | Mahakal Pan Bhandar",
  },
  description: "Discover freshly folded paan, traditional mouth fresheners and thoughtful festive gifts from Mahakal Pan Bhandar.",
  icons: {
    icon: "/assets/brand-identity.png",
    apple: "/exported-images/brand-icon/brand-icon.png",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <StorefrontProvider>
          <SiteHeader />
          <main>{children}</main>
          <SiteFooter />
        </StorefrontProvider>
      </body>
    </html>
  );
}
