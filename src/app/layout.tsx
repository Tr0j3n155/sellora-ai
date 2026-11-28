import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Aimee — Your AI Marketing, Social Media & Sales Employee",
  description: "One AI employee that connects your accounts, learns your products, creates content and images, publishes, replies, sells on WhatsApp, runs ads and reports results.",
  keywords: ["AI employee", "AI marketing", "social media automation", "WhatsApp sales", "AI ads", "content studio"],
  authors: [{ name: "Aimee AI" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "Aimee — Your AI Marketing Employee",
    description: "Creates content, generates visuals, manages comments, sells on WhatsApp, runs ads and reports insights — with your approval.",
    siteName: "Aimee",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
