// What is picked and sits on a locked tag (#558) is drawn in red, not the person's selection colour: it can be looked at
// and measured, but the engine refuses to move, edit or delete it.

import type { Scene } from "../engine";
import { EMPTY, type Sel } from "../selection";

/** The picked groups and components split by whether their tag is locked (everything else stays with `free`). */
export function splitLocked(sel: Sel, scene: Pick<Scene, "groups" | "instances" | "lockedTags">): { free: Sel; locked: Sel } {
  const tags = new Set(scene.lockedTags ?? []);
  if (!tags.size || (!sel.groups.length && !sel.instances.length)) return { free: sel, locked: EMPTY };
  const lockedGroups = new Set(scene.groups.filter((g) => g.tag != null && tags.has(g.tag)).map((g) => g.id));
  const lockedInstances = new Set(scene.instances.filter((i) => i.tag != null && tags.has(i.tag)).map((i) => i.id));
  return {
    free: { ...sel, groups: sel.groups.filter((g) => !lockedGroups.has(g)), instances: sel.instances.filter((i) => !lockedInstances.has(i)) },
    locked: { ...EMPTY, groups: sel.groups.filter((g) => lockedGroups.has(g)), instances: sel.instances.filter((i) => lockedInstances.has(i)) },
  };
}
