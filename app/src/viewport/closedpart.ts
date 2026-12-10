// A face tool (Push/Pull, Offset, Inset, Follow Me, Wall pull, Roof) needs raw geometry, and a component that is not open
// is one piece (#562). The pick lands on the placement, not on a face, so the tool used to do nothing and say nothing.
// This names the component so the tool can tell the person to open it.

import type { Scene } from "../engine";

/** The tools that act on a face's own geometry */
export const FACE_TOOLS: ReadonlySet<string> = new Set(["push", "offset", "inset", "followme", "wallpull", "room", "roof"]);

export interface ClosedPart {
  /** the placement the pick landed on */
  id: number;
  /** its name, else its component's, else empty */
  name: string;
}

/** The closed component a pick landed on: a hit that owns no face, whose owner is a component placement. */
export function closedPartOf(scene: Pick<Scene, "instances" | "components">, pick: { face: unknown; owner: number }): ClosedPart | null {
  if (pick.face) return null;
  const inst = scene.instances.find((i) => i.id === pick.owner);
  if (!inst) return null;
  const name = inst.name || scene.components.find((c) => c.id === inst.component)?.name || "";
  return { id: inst.id, name };
}
