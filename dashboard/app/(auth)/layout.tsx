import type { Viewport } from "next";

// phone browsers colour their status bar to match the blue header
export const viewport: Viewport = {
  themeColor: [{ media: "(max-width: 959px)", color: "#1f4fd1" }],
};

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return children;
}
