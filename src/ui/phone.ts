import { useSyncExternalStore } from "react";

/** The same width as the phone rules in style.css. The tests run without a browser, so there is no screen to ask. */
const narrow = typeof matchMedia === "function" ? matchMedia("(max-width: 860px)") : null;
const follow = (changed: () => void) => {
  narrow?.addEventListener("change", changed);
  return () => narrow?.removeEventListener("change", changed);
};

export const isPhone = () => narrow?.matches ?? false;
/** Follows the screen, so turning the phone or resizing the window updates the page. */
export const usePhone = () => useSyncExternalStore(follow, isPhone, isPhone);
