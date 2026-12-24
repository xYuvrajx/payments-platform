import type { Viewport } from "next";

// matches the blue header on phones
export const viewport: Viewport = {
  themeColor: [{ media: "(max-width: 959px)", color: "#1f4fd1" }],
};

// runs before the page is painted
const SKIP_WHEN_LOGGED_IN = `try {
  if (localStorage.getItem("token")) {
    const next = new URLSearchParams(location.search).get("next");
    location.replace(next && new URL(next, location.origin).pathname === next ? next : "/home");
  }
} catch {}`;

// a form sent before React is ready would reload the page and empty it
const HOLD_FORM = `addEventListener("submit", (event) => event.preventDefault());`;

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `${SKIP_WHEN_LOGGED_IN}\n${HOLD_FORM}` }} />
      {children}
    </>
  );
}
