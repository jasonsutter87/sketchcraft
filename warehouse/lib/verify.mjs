// The checks every built model must pass before it is written. Returns a list of problems; empty means it passed.
import { checkAgainstSpec } from "./spec_check.mjs";

export const MAX_FACES = 4000; // a warehouse model stays light enough to drop into a scene dozens of times
export const SIZE_TOLERANCE = { absolute: 0.01, relative: 0.01 }; // metres, and a fraction of the declared side
const FLOOR_EPSILON = 1e-3; // nothing may sink below the ground by more than a millimetre

export const extentOf = (bounds) => bounds.max.map((hi, i) => hi - bounds.min[i]);
const count = (commands, cmd) => commands.filter((c) => c.cmd === cmd).length;

/** the online viewer's model file, when the build made one: JSON with a format number and a base picture (the viewer reads it with its own validator) */
function viewProblems(view) {
  let data;
  try { data = JSON.parse(Buffer.from(view).toString("utf8")); } catch { return ["the viewer file is not JSON"]; }
  if (typeof data?.format !== "number" || !Array.isArray(data.pictures) || typeof data.pictures[0] !== "string") return ["the viewer file has no format or picture"];
  return [];
}

/** @param meta the recipe's meta, @param params the resolved params, @param built {commands, run, info, doc, view} */
export function verify(meta, params, { commands, run, info, doc, view }) {
  const problems = checkAgainstSpec(commands);
  if (!run.ok) return [...problems, `the commands failed: ${run.error ?? run.stopped}`];
  const begins = count(commands, "begin_group"), ends = count(commands, "end_group");
  if (begins !== ends) problems.push(`${begins} begin_group but ${ends} end_group`);
  if (info.active_group != null || info.editing != null) problems.push("a group is still open");
  const top = Object.values(doc.groups).filter((g) => g.parent == null);
  if (top.length !== 1) problems.push(`${top.length} top-level groups, want exactly 1`);
  else if (top[0].name !== meta.name) problems.push(`top-level group is "${top[0].name}", want "${meta.name}"`);
  if (Object.values(doc.faces).some((f) => f.group == null)) problems.push("a face sits outside the model group");
  if (info.faces > MAX_FACES) problems.push(`${info.faces} faces, cap is ${MAX_FACES}`);
  if (info.bounds.min[2] < -FLOOR_EPSILON) problems.push(`goes below z=0 (${info.bounds.min[2]})`);
  const want = meta.size(params), got = extentOf(info.bounds);
  want.forEach((w, i) => {
    if (Math.abs(got[i] - w) > Math.max(SIZE_TOLERANCE.absolute, SIZE_TOLERANCE.relative * w)) {
      problems.push(`${"xyz"[i]} size is ${got[i].toFixed(3)} m, declared ${w.toFixed(3)} m`);
    }
  });
  if (view) problems.push(...viewProblems(view));
  return problems;
}
