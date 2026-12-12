// Build with friends: drawing what the others have selected costs a scan of the model for every group, so what one
// remote person can ask of the drawing is capped, and it is only redrawn when someone's selection changed.
import type { RemoteView } from "../viewport/presence";
import type { PeerSelection } from "./wire";

/** Most groups, and most components, of one remote person's selection that are drawn (the rest are still tinted by face). */
export const MAX_REMOTE_GROUPS = 20;

/** A remote selection as it is drawn: the groups and components it names are cut to the cap. */
export const cappedSelection = (sel: PeerSelection): PeerSelection => ({ ...sel, groups: sel.groups.slice(0, MAX_REMOTE_GROUPS), instances: sel.instances.slice(0, MAX_REMOTE_GROUPS) });

/** Says whether anyone's selection (or colour) differs from the last time: a moving pointer alone is not a reason to redraw. */
export const remoteSelectionKey = (remotes: readonly RemoteView[]): string =>
  remotes
    .filter((r) => r.cursor?.sel)
    .map((r) => `${r.id}${r.color}${JSON.stringify(r.cursor!.sel)}`)
    .join("|");
