import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";

import "./globals.css";

const body = Figtree({
  variable: "--font-face",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Scent Syntax",
    template: "%s · Scent Syntax",
  },
  description:
    "Perfume inventory, sales, and profit management for Scent Syntax.",
  applicationName: "Scent Syntax",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Scent Syntax",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#f3f4f6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${body.variable} h-full antialiased`}
      style={{ backgroundColor: "#f3f4f6" }}
    >
      <body className="min-h-full" style={{ backgroundColor: "#f3f4f6" }}>
        {children}
      </body>
    </html>
  );
}
