import { useSyncExternalStore } from "react";

/** The same width as the phone rules in style.css. */
const narrow = matchMedia("(max-width: 860px)");
const follow = (changed: () => void) => {
  narrow.addEventListener("change", changed);
  return () => narrow.removeEventListener("change", changed);
};

export const isPhone = () => narrow.matches;
/** Follows the screen, so turning the phone or resizing the window updates the page. */
export const usePhone = () => useSyncExternalStore(follow, isPhone);
