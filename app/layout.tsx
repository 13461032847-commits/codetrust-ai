import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const baseUrl = new URL(`${host.includes("localhost") ? "http" : "https"}://${host}`);
  const description = "A risk-aware collaboration interface for reviewing and approving AI-generated code changes.";

  return {
    metadataBase: baseUrl,
    title: "CodeTrust AI — Enterprise Agent Review",
    description,
    icons: { icon: "/favicon.svg", shortcut: "/favicon.svg" },
    openGraph: {
      title: "CodeTrust AI",
      description: "Understand. Verify. Approve.",
      type: "website",
      images: [{ url: new URL("/og.png", baseUrl).toString(), width: 1744, height: 907, alt: "CodeTrust AI enterprise agent review dashboard" }],
    },
    twitter: { card: "summary_large_image", title: "CodeTrust AI", description, images: [new URL("/og.png", baseUrl).toString()] },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body className={`${geistSans.variable} ${geistMono.variable}`}>{children}</body></html>;
}
