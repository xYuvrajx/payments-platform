"use client";

import { useLayoutEffect } from "react";

declare global {
  interface Window {
    earlyPress?: HTMLElement | null;
  }
}

const KEEP_PRESS = `onclick = (event) => { earlyPress = event.target.closest("button[type=button]") }`;

// a button pressed before React is ready is pressed again once it is
export default function EarlyPress() {
  useLayoutEffect(() => {
    window.onclick = null;
    window.earlyPress?.click();
    window.earlyPress = null;
  }, []);

  return <script dangerouslySetInnerHTML={{ __html: KEEP_PRESS }} />;
}
