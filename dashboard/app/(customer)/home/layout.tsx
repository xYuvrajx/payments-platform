import type { Metadata } from "next";

// with a plain string, child pages lose the title suffix
export const metadata: Metadata = {
  title: { default: "Home", template: "%s · payments-by-yuvraj" },
};

export default function HomeLayout({ children }: LayoutProps<"/home">) {
  return children;
}
