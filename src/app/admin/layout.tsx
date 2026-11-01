import type { Metadata } from "next";

export const metadata: Metadata = {
  title: { absolute: "Store Admin | Mahakal Pan Bhandar" },
  description: "Manage Mahakal Pan Bhandar store operations.",
  icons: {
    icon: "/admin/icon.svg",
    apple: "/exported-images/brand-icon/brand-icon.png",
  },
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
