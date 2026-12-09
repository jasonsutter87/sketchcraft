// A phone's on-screen keyboard: once it is up (the window has been resized for it, see MainActivity.kt) the field being
// typed into is scrolled to the middle of what is left, so a field in a panel is not left half under the keyboard.

/** how long the keyboard takes to come up and the window to settle, before the field is brought into view */
const KEYBOARD_SETTLE_MS = 350;

const TYPED_INTO = "input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]), textarea, select";

/** Brings a focused field into view once the keyboard is up. Returns the function that stops it. */
export function keepFocusedFieldInView(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onFocus = (e: FocusEvent) => {
    const el = e.target as Element | null;
    if (!el?.matches?.(TYPED_INTO)) return;
    clearTimeout(timer);
    timer = setTimeout(() => el.scrollIntoView({ block: "center", inline: "nearest" }), KEYBOARD_SETTLE_MS);
  };
  document.addEventListener("focusin", onFocus);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("focusin", onFocus);
  };
}
