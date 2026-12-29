/** Tells the button under the pointer where the pointer is, so its light can follow. */
export function followPointer() {
  document.addEventListener("pointermove", (e) => {
    const button = (e.target as Element).closest?.<HTMLElement>("button, .button");
    if (!button) return;
    const box = button.getBoundingClientRect();
    button.style.setProperty("--px", `${e.clientX - box.left}px`);
    button.style.setProperty("--py", `${e.clientY - box.top}px`);
  }, { passive: true });
}
