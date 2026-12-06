// The file of a spec: `name.intent.dsl`.
import { basename } from "node:path";

export const DSL_EXT = ".intent.dsl";

/** A spec's name without its folder and its ending: `apps/02-todo.intent.dsl` is `02-todo`. */
export const specName = (file: string): string => basename(file).replace(/\.intent\.dsl$/, "");

/** The file of the spec at this path: `path.intent.dsl`. */
export const specFile = (path: string): string => `${path}${DSL_EXT}`;
