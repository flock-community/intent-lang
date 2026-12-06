// The files of a spec: `name.intent` (language 1) or `name.intent.dsl` (language 2, dsl-lang).
import { existsSync } from "node:fs";
import { basename } from "node:path";

export const DSL_EXT = ".intent.dsl";

/** A spec's name without its folder and its ending: `apps/02-todo.intent.dsl` is `02-todo`. */
export const specName = (file: string): string => basename(file).replace(/\.intent(\.dsl)?$/, "");

/** `path.intent`, or `path.intent.dsl` when only that one is there. */
export const specFile = (path: string): string => (!existsSync(`${path}.intent`) && existsSync(`${path}${DSL_EXT}`) ? `${path}${DSL_EXT}` : `${path}.intent`);
