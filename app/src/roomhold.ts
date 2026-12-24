// Build with friends, for a window that previews: while the host's window has a preview on the undo stack, guests' steps wait
// (group/session.ts `hold`), so the preview stays the newest step and its take-back removes it and nothing else.
// Apart from engine.ts so that a window's code can ask for it without the page's engine.
let roomHold: (() => () => void) | null = null;
export const setRoomHold = (hold: (() => () => void) | null) => void (roomHold = hold);
/** Ask the room to hold guests' steps; returns the release. Not in a room: nothing to hold. */
export const holdRoom = (): (() => void) => roomHold?.() ?? (() => {});
