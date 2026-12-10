// The device the wheel handler last saw for certain, kept
// across launches (#232). See wheel.ts.
import { type WheelMemory } from "./wheel";

export const WHEEL_SEEN_KEY = "sketchcraft.wheelSeen";

export function readWheelSeen(): WheelMemory["sure"] {
  try {
    const v = localStorage.getItem(WHEEL_SEEN_KEY);
    return v === "mouse" || v === "trackpad" ? v : null;
  } catch {
    return null;
  }
}
