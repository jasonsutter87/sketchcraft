// Starting from the welcome screen: a blank model or a template takes the place of the model that is open. When that one
// has work the person is asked first (the same question the finished examples ask), and what the start does is one undo step.
import type { Reply } from "./engine";

/** What the question says about the model that is open: it is kept in Backups. */
export const REPLACE_HINT = "It takes the place of the model you have open. That one is kept: File › Restore from backup… brings it back.";

/** The model has work worth asking about: an empty one is replaced without a word. */
export const hasWork = (faces: number | undefined): boolean => (faces ?? 0) > 0;

/** Ask first when the open model has work. `ask` is the app's yes/no question; true when the start may go on. */
export async function mayReplace(faces: number | undefined, name: string, ask: (title: string, hint: string, ok: string) => Promise<boolean>): Promise<boolean> {
  return !hasWork(faces) || ask(`Start the ${name}?`, REPLACE_HINT, "Start");
}

/** Run `build` (the new model and what goes in it) as one undo step: a batch of the engine's, closed whatever happens. */
export async function inOneStep<T>(exec: (cmd: Record<string, unknown>) => Promise<Reply>, build: () => Promise<T>): Promise<T> {
  const b = await exec({ cmd: "begin_batch" });
  try {
    return await build();
  } finally {
    if (b.ok) await exec(typeof b.batch === "number" ? { cmd: "end_batch", id: b.batch } : { cmd: "end_batch" });
  }
}
