import type { KeyboardEvent } from "react";

// Holding Enter repeats the keydown, and each repeat would submit or click again: one press, one action
export function ignoreHeldEnter(event: KeyboardEvent) {
  if (event.key === "Enter" && event.repeat) event.preventDefault();
}
