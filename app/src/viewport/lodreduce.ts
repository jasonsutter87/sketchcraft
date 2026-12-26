// Display only. Keep original corners (including their front/back colours and normals) and let
// meshoptimizer collapse short edges across the seams of the unindexed triangle list.
import { MeshoptSimplifier as simplifier } from "meshoptimizer/simplifier";

export async function reduceFaces(positions: Float32Array): Promise<Uint32Array | null> {
  if (!simplifier.supported) return null;
  await simplifier.ready;
  const corners = positions.length / 3;
  const input = Uint32Array.from({ length: corners }, (_, i) => i);
  const [indices] = simplifier.simplify(input, positions, 3, Math.floor(corners / 12) * 3, 0.035, ["Permissive"]);
  // Don't spend another draw call on a marginal saving, or show a nearly vanished component.
  return indices.length >= 36 && indices.length <= corners * 0.8 ? indices : null;
}
