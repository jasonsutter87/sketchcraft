import type { Sel } from "./selection";
import { parseOneLength } from "./units";

export type Size = [number, number, number];

export const onePart = (sel: Sel): number | null => (sel.instances.length === 1 && sel.faces.length + sel.groups.length + sel.edges.length === 0 ? sel.instances[0] : null);

export function resizeCommand(ids: number[], axis: number | "longest", size: number, local: boolean): Record<string, unknown> {
  return { cmd: "scale", ids, to: { axis, size }, keep_contact: true, ...(local ? { local: true } : {}) };
}

export function moveCommand(ids: number[], axis: number, value: number): Record<string, unknown> {
  return { cmd: "move", ids, to: { axis, value } };
}

export function lengthAttr(name: string, typed: string): string {
  if (!/^len[xyz]$/i.test(name) || /^\s*=/.test(typed) || !/[,a-z'"′″’”]/i.test(typed)) return typed;
  const meters = parseOneLength(typed, "m");
  return Number.isFinite(meters) ? String(+meters.toFixed(9)) : typed;
}

export function lengthAttrs(attrs: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, lengthAttr(k, v)]));
}

export function changedAttrs(next: Record<string, string>, shown: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== shown[k.toLowerCase()]));
}
