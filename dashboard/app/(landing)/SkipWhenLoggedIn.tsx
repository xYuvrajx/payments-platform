"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { hasToken } from "@/lib/api";

// runs before the page is painted
const SKIP_WHEN_LOGGED_IN = `try { if (localStorage.getItem("token")) location.replace("/home") } catch {}`;

export default function SkipWhenLoggedIn() {
  const router = useRouter();

  // the script doesn't run again when Back returns here
  useEffect(() => {
    if (hasToken()) router.replace("/home");
  }, [router]);

  return <script dangerouslySetInnerHTML={{ __html: SKIP_WHEN_LOGGED_IN }} />;
}
