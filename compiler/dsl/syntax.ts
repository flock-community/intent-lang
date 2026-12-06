// dsl-lang (https://dsl-lang.io): the syntax of Kotlin, nothing more. The parser is dsl-lang's own, the
// `@flock/dsl-lang` package; this module adds what the package leaves to the language server: checking a
// script against a schema.
import { parse, type DslCall, type DslFile, type DslProblem, type DslRange, type DslValue } from "@flock/dsl-lang";

export type { DslArgument, DslBlock, DslCall, DslComment, DslFile, DslName, DslNumber, DslPosition, DslProblem, DslQualified, DslRange, DslString, DslValue } from "@flock/dsl-lang";

/** Parses the text of a spec. It never throws: what is wrong is in `problems`. */
export const parseDsl = (text: string): DslFile => parse(text);

/** What a schema does not allow, with the code the language server gives it. */
export interface SchemaProblem {
  range: DslRange;
  code: "unknown-keyword" | "misplaced-keyword" | "missing-keyword" | "repeated-keyword" | "unexpected-block" | "unexpected-statement";
  message: string;
}

// ---------------------------------------------------------------- schema

/** A keyword of a DSL, as a dsl-lang schema says it (`.dsl/<name>.json`). */
export interface Keyword {
  /** The keywords that may stand in its block; without it the keyword takes no block. */
  block?: string[];
  /** The keywords of `block` that have to stand in its block, at least once. */
  required?: string[];
  /** The keywords of `block` that may stand in its block at most once. */
  single?: string[];
  /** Of what kind each argument usually is: what completion writes. */
  arguments?: string[];
  description?: string;
}
export interface Schema {
  root: string[];
  keywords: Record<string, Keyword>;
}

/**
 * The statements a schema does not allow (dsl-lang's Checker.kt): a statement has to be a keyword of the
 * schema, in a place where the schema allows it, with the keywords it requires in its block and no more
 * than one of those it takes once. Arguments are free.
 */
export function checkSchema(file: DslFile, schema: Schema): SchemaProblem[] {
  const problems: SchemaProblem[] = [];
  const nameRange = (c: DslCall): DslRange => ({ start: c.range.start, end: { line: c.range.start.line, offset: c.range.start.offset + c.name.length, column: c.range.start.column + c.name.length } });
  const allowedHere = (allowed: string[] | undefined) => (allowed === undefined ? "" : allowed.length ? `. Allowed here: ${allowed.join(", ")}` : ". Nothing is allowed here");
  const at1 = (r: DslRange): DslRange => ({ start: r.start, end: { ...r.start, offset: r.start.offset + 1, column: r.start.column + 1 } });
  const check = (statements: DslValue[], allowed: string[] | undefined, parent: string | undefined) => {
    for (const s of statements) {
      if (s.kind !== "call") {
        problems.push({ range: s.kind === "block" ? at1(s.range) : s.range, code: "unexpected-statement", message: `Expected a keyword${allowedHere(allowed)}` });
        continue;
      }
      const keyword = Object.hasOwn(schema.keywords, s.name) ? schema.keywords[s.name] : undefined;
      if (!keyword) problems.push({ range: nameRange(s), code: "unknown-keyword", message: `Unknown keyword '${s.name}'${allowedHere(allowed)}` });
      else if (allowed && !allowed.includes(s.name)) problems.push({ range: nameRange(s), code: "misplaced-keyword", message: `'${s.name}' is not allowed ${parent === undefined ? "at the top of the file" : `in '${parent}'`}${allowedHere(allowed)}` });
      if (keyword) {
        const written = (s.block?.statements ?? []).flatMap((c) => (c.kind === "call" ? [c] : []));
        const missing = (keyword.required ?? []).filter((r) => !written.some((c) => c.name === r));
        if (missing.length) problems.push({ range: nameRange(s), code: "missing-keyword", message: `'${s.name}' requires ${missing.map((m) => `'${m}'`).join(", ")} in its block` });
        const seen = new Set<string>();
        for (const c of written) {
          if (!(keyword.single ?? []).includes(c.name)) continue;
          if (seen.has(c.name)) problems.push({ range: nameRange(c), code: "repeated-keyword", message: `'${c.name}' may stand in '${s.name}' only once` });
          seen.add(c.name);
        }
      }
      if (!s.block) continue;
      if (keyword && !keyword.block) problems.push({ range: at1(s.block.range), code: "unexpected-block", message: `'${s.name}' does not take a block` });
      // In a block that is itself a mistake, anything that is a keyword may stand: one mistake, one error
      check(s.block.statements, keyword?.block, keyword ? s.name : undefined);
    }
  };
  check(file.statements, schema.root, undefined);
  return problems;
}
