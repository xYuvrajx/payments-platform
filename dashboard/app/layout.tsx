import type { Metadata } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import "./globals.css";

const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-sans" });

export const metadata: Metadata = {
  // link previews need a full address for their image
  metadataBase: new URL("https://payments-by-yuvraj.vercel.app"),
  title: { default: "payments-by-yuvraj", template: "%s · payments-platform" },
  description: "Pay anyone with a UPI ID and approve shop payments with your PIN",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  );
}
