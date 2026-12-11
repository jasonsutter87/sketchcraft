// The commands a recipe emits are SketchCraft AI training data, so they must be in the training command table
// (tools/minimodel/lib/spec.mjs): a known command, only its fields, every required field present.
import { COMMANDS } from "../../tools/minimodel/lib/spec.mjs";

const TABLE = new Map(COMMANDS.map(([name, fields]) => [name, fields]));

/** problems with a command list against the spec table; empty means every command fits it */
export function checkAgainstSpec(commands) {
  const problems = new Set();
  for (const { cmd, ...fields } of commands) {
    const spec = TABLE.get(cmd);
    if (!spec) { problems.add(`"${cmd}" is not in the training command table`); continue; }
    for (const key of Object.keys(fields)) if (!(key in spec)) problems.add(`${cmd}: field "${key}" is not in the table`);
    for (const [key, code] of Object.entries(spec)) if (!code.endsWith("?") && !(key in fields)) problems.add(`${cmd}: required field "${key}" is missing`);
  }
  return [...problems];
}
