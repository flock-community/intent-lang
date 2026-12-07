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
  code:
    | "unknown-keyword" | "misplaced-keyword" | "missing-keyword" | "repeated-keyword" | "unexpected-block" | "unexpected-statement"
    | "missing-argument" | "unexpected-argument" | "unknown-argument" | "repeated-argument" | "invalid-argument"
    | "unresolved-reference" | "ambiguous-reference" | "duplicate-name";
  message: string;
  /** Of a problem with an argument: the statement the argument is of. */
  statement?: DslRange;
}

// ---------------------------------------------------------------- schema

/** An argument of a keyword, as a dsl-lang schema says it. */
export interface Parameter {
  /** A script may write it, as in `row = 1`, or give the arguments in the order of the schema. */
  name: string;
  /**
   * `string`, `number`, `boolean`, `any` (not checked), `name` (a string that names the statement, so that another
   * can refer to it; only the first argument), or a name from the schema's `types`. Without it, and without `enum`
   * and `ref`: `any`.
   */
  type?: string;
  /** The values that are allowed. */
  enum?: (string | number | boolean)[];
  /** The keyword, or keywords, of which a statement is referred to: a name without quotes. */
  ref?: string | string[];
  optional?: boolean;
  description?: string;
}

/** A keyword of a DSL, as a dsl-lang schema says it (`.dsl/<name>.json`). */
export interface Keyword {
  /** The keywords that may stand in its block; without it the keyword takes no block. */
  block?: string[];
  /** The keywords of `block` that have to stand in its block, at least once. */
  required?: string[];
  /** The keywords of `block` that may stand in its block at most once. */
  single?: string[];
  /** What it takes between its parentheses, in order; without it its arguments are free. */
  arguments?: Parameter[];
  description?: string;
}
export interface Schema {
  root: string[];
  /** Enums that more keywords use, by the name a `type` gives them. */
  types?: Record<string, { enum: (string | number | boolean)[] }>;
  keywords: Record<string, Keyword>;
}

const KINDS = ["string", "number", "boolean", "any", "name"];

/** What is wrong with a schema itself (dsl-lang's Schema.invalid): the language server does not use such a schema. */
export function invalidSchema(schema: Schema): string[] {
  const out: string[] = [];
  const isName = (t: string) => /^[\p{L}_][\p{L}\p{N}_]*$/u.test(t);
  for (const r of schema.root) if (!Object.hasOwn(schema.keywords, r)) out.push(`root names '${r}', which is not in keywords`);
  for (const [name, k] of Object.entries(schema.keywords)) {
    if (!isName(name)) out.push(`the keyword '${name}' is not a name`);
    for (const b of k.block ?? []) if (!Object.hasOwn(schema.keywords, b)) out.push(`the block of '${name}' names '${b}', which is not in keywords`);
    for (const b of [...(k.required ?? []), ...(k.single ?? [])]) if (!k.block?.includes(b)) out.push(`'${b}' is required or single in '${name}', but not in its block`);
    if (!k.arguments) continue;
    const of = `the arguments of '${name}'`;
    for (const a of k.arguments) {
      if (a.type !== undefined && !KINDS.includes(a.type) && !Object.hasOwn(schema.types ?? {}, a.type)) out.push(`${of} name '${a.type}', which is not one of ${KINDS.join(", ")}`);
      for (const r of a.ref === undefined ? [] : [a.ref].flat()) if (!Object.hasOwn(schema.keywords, r)) out.push(`${of} refer to '${r}', which is not in keywords`);
      if (a.ref !== undefined && ![a.ref].flat().length) out.push(`${of} have a ref that names no keyword`);
      if (a.enum && !a.enum.length) out.push(`${of} have an enum without values`);
      if (a.enum && a.ref !== undefined) out.push(`${of} have an argument that is both an enum and a ref`);
      if (!isName(a.name)) out.push(`${of} name '${a.name}', which is not a name`);
    }
    const names = k.arguments.map((a) => a.name);
    for (const n of new Set(names.filter((n, i) => names.indexOf(n) !== i))) out.push(`${of} name '${n}' twice`);
    const naming = k.arguments.filter((a) => !a.enum && a.ref === undefined && a.type === "name");
    if (naming.length > 1) out.push(`${of} have more than one that names the statement`);
    if (naming.length && naming[0] !== k.arguments[0]) out.push(`${of} have '${naming[0].name}' as the name of the statement, which has to be the first argument`);
    const firstOptional = k.arguments.findIndex((a) => a.optional);
    if (firstOptional >= 0 && k.arguments.slice(firstOptional).some((a) => !a.optional)) out.push(`${of} have one that has to be given after one that may be left out`);
  }
  return out;
}

/**
 * The statements a schema does not allow (dsl-lang's Checker.kt): a statement has to be a keyword of the
 * schema, in a place where the schema allows it, with the keywords it requires in its block and no more
 * than one of those it takes once. The arguments of a keyword that says what it takes are checked against
 * that, and a reference has to point at a statement of the script (`checkArguments`).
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
  problems.push(...checkArguments(file, schema));
  return problems.sort((a, b) => a.range.start.offset - b.range.start.offset);
}

/** A statement of a keyword of the schema: what a reference points at. */
interface Declaration {
  call: DslCall;
  keyword: string;
  parent: Declaration | undefined;
  /** Its name, when the keyword has an argument that names the statement and the script gives it as a string. */
  name?: string;
  nameRange?: DslRange;
  children: Declaration[];
  bound: { value: DslValue; parameter: Parameter }[];
}

/**
 * The arguments a schema does not allow (dsl-lang's References.kt): each argument of a keyword that says what it
 * takes has to be one of them, of the kind the schema says, and given once. A value between quotes is a string
 * and a name without quotes is a reference: a reference is a name, or a path with a dot between its steps, where
 * each step goes into the block of the one before it. The first step is looked for in the whole script. A
 * reference has to exist and to mean one statement, and a name is of one statement of its keyword.
 */
export function checkArguments(file: DslFile, schema: Schema): SchemaProblem[] {
  const problems: SchemaProblem[] = [];
  let current: DslCall | undefined;
  const error = (range: DslRange, message: string, code: SchemaProblem["code"]) => void problems.push({ range, code, message, statement: current?.range });
  const nameRange = (c: DslCall): DslRange => ({ start: c.range.start, end: { line: c.range.start.line, offset: c.range.start.offset + c.name.length, column: c.range.start.column + c.name.length } });
  const enumOf = (p: Parameter) => p.enum ?? (p.type !== undefined && !KINDS.includes(p.type) ? schema.types?.[p.type]?.enum : undefined);
  const refOf = (p: Parameter) => (p.ref === undefined ? undefined : [p.ref].flat());
  const written = (v: string | number | boolean) => (typeof v === "string" ? `"${v}"` : String(v));
  const describe = (p: Parameter): string => {
    const [values, ref] = [enumOf(p), refOf(p)];
    if (values) return "one of " + values.map(written).join(", ");
    if (ref) return "a reference to a " + ref.join(" or ");
    return p.type === "string" || p.type === "name" ? "a string" : p.type === "number" ? "a number" : p.type === "boolean" ? "true or false" : "a value";
  };
  const label = (d: Declaration) => d.name ?? d.keyword;

  // ---- what the script declares
  const all: Declaration[] = [];
  const bind = (call: DslCall, parameters: Parameter[]): Declaration["bound"] => {
    const bound: Declaration["bound"] = [];
    const given = new Set<Parameter>();
    let position = 0;
    for (const argument of call.arguments) {
      let parameter: Parameter | undefined;
      if (argument.name === null) {
        parameter = parameters[position++];
        if (!parameter) {
          error(argument.range, `'${call.name}' takes ${parameters.length ? `at most ${parameters.length} argument${parameters.length === 1 ? "" : "s"}` : "no arguments"}`, "unexpected-argument");
          continue;
        }
      } else {
        parameter = parameters.find((p) => p.name === argument.name);
        if (!parameter) {
          const at = { start: argument.range.start, end: { ...argument.range.start, offset: argument.range.start.offset + argument.name.length, column: argument.range.start.column + argument.name.length } };
          error(at, `'${call.name}' has no argument '${argument.name}'${parameters.length ? `. It has: ${parameters.map((p) => p.name).join(", ")}` : ""}`, "unknown-argument");
          continue;
        }
      }
      if (given.has(parameter)) {
        error(argument.range, `'${parameter.name}' is given twice`, "repeated-argument");
        continue;
      }
      given.add(parameter);
      bound.push({ value: argument.value, parameter });
    }
    for (const p of parameters) if (!p.optional && !given.has(p)) error(nameRange(call), `'${call.name}' misses '${p.name}': ${describe(p)}`, "missing-argument");
    return bound;
  };
  const declare = (statements: DslValue[], parent: Declaration | undefined) => {
    for (const s of statements) {
      if (s.kind === "block") declare(s.statements, parent);
      if (s.kind !== "call") continue;
      const keyword = Object.hasOwn(schema.keywords, s.name) ? schema.keywords[s.name] : undefined;
      let d: Declaration | undefined;
      if (keyword) {
        d = { call: s, keyword: s.name, parent, children: [], bound: [] };
        all.push(d);
        parent?.children.push(d);
        if (keyword.arguments) {
          current = s;
          d.bound = bind(s, keyword.arguments);
          const naming = keyword.arguments.find((p) => !p.enum && p.ref === undefined && p.type === "name");
          const name = d.bound.find((b) => b.parameter === naming)?.value;
          if (name?.kind === "string") (d.name = name.value), (d.nameRange = name.range);
        }
      }
      if (s.block) declare(s.block.statements, d ?? parent);
    }
  };
  declare(file.statements, undefined);
  const top = all.filter((d) => !d.parent);

  // ---- references
  interface Step { text: string; index: number | null; range: DslRange }
  const path = (v: DslValue): Step[] | undefined => {
    if (v.kind === "name") return [{ text: v.name, index: v.index, range: v.range }];
    if (v.kind !== "qualified") return undefined;
    const [left, right] = [path(v.receiver), path(v.selector)];
    return left && right ? [...left, ...right] : undefined;
  };
  const match = (scope: Declaration[], step: Step): Declaration[] => {
    if (step.index !== null) return scope.filter((d) => d.keyword === step.text).slice(step.index, step.index + 1);
    const named = scope.filter((d) => d.name === step.text);
    return named.length ? named : scope.filter((d) => d.keyword === step.text);
  };
  const reference = (value: DslValue, parameter: Parameter, allowed: string[]) => {
    const steps = path(value);
    if (!steps) return error(value.range, `Expected ${describe(parameter)}${value.kind === "string" ? ", written without quotes" : ""}`, "invalid-argument");
    let chains: Declaration[][] = match(steps[0].index === null ? all : top, steps[0]).map((d) => [d]);
    let matched = chains.length ? 1 : 0;
    for (; matched && matched < steps.length; matched++) {
      const next = chains.flatMap((chain) => match(chain[chain.length - 1].children, steps[matched]).map((d) => [...chain, d]));
      if (!next.length) break;
      chains = next;
    }
    if (matched < steps.length) {
      const step = steps[matched];
      const scope = matched === 0 ? top : chains.flatMap((chain) => chain[chain.length - 1].children);
      const where = matched === 0 ? "The script" : `'${steps[matched - 1].text}'`;
      const count = scope.filter((d) => d.keyword === step.text).length;
      let message: string;
      if (step.index !== null && count > 0) message = `${where} has ${count} '${step.text}': the index goes ${count === 1 ? "no further than 0" : `from 0 to ${count - 1}`}`;
      else if (step.index !== null) message = `${where} has no '${step.text}'`;
      else if (matched > 0) {
        const has = [...new Set(scope.map(label))];
        message = `${where} has no '${step.text}'${has.length ? `. It has: ${has.join(", ")}` : ""}`;
      } else if (steps.length > 1) message = `Unknown '${step.text}'`;
      else {
        const declared = [...new Set(all.filter((d) => allowed.includes(d.keyword)).map(label))];
        message = `Unknown ${allowed.join(" or ")} '${step.text}'${declared.length ? `. Declared: ${declared.join(", ")}` : ""}`;
      }
      return error(step.range, message, "unresolved-reference");
    }
    const last = steps[steps.length - 1];
    const fitting = chains.filter((chain) => allowed.includes(chain[chain.length - 1].keyword));
    if (!fitting.length) {
      const other = chains[0][chains[0].length - 1];
      return error(value.range, `Expected ${describe(parameter)}, but '${last.text}${last.index !== null ? `[${last.index}]` : ""}' is a ${other.keyword}`, "unresolved-reference");
    }
    const atTop = fitting.filter((chain) => !chain[0].parent);
    if (fitting.length > 1 && atTop.length !== 1) {
      const what = fitting.every((chain) => chain[chain.length - 1].name === last.text) ? "have that name" : `are a '${last.text}'`;
      error(value.range, `'${last.text}' is ambiguous: ${fitting.length} statements ${what}. Give each a name of its own, or write which one it is: ${last.text}[0]`, "ambiguous-reference");
    }
  };
  const literal = (v: DslValue): string | number | boolean | null => (v.kind === "string" || v.kind === "boolean" ? v.value : v.kind === "number" ? v.value : null);
  for (const d of all)
    for (const { value, parameter } of d.bound) {
      current = d.call;
      const [values, ref] = [enumOf(parameter), refOf(parameter)];
      if (values) {
        const l = literal(value);
        if (l === null || !values.includes(l)) error(value.range, `${value.source} is not allowed. Expected ${describe(parameter)}`, "invalid-argument");
      } else if (ref) reference(value, parameter, ref);
      else {
        const t = parameter.type ?? "any";
        const fits = t === "string" || t === "name" ? value.kind === "string" : t === "number" ? value.kind === "number" : t === "boolean" ? value.kind === "boolean" : true;
        if (!fits) error(value.range, `Expected ${describe(parameter)}${value.kind === "name" && (t === "string" || t === "name") ? `: write "${value.name}"` : ""}`, "invalid-argument");
      }
    }

  // ---- a name is of one statement of its keyword
  const seen = new Set<string>();
  for (const d of all) {
    current = d.call;
    if (d.name === undefined) continue;
    const key = `${d.keyword} ${d.name}`;
    if (seen.has(key)) error(d.nameRange!, `'${d.name}' is already declared as a ${d.keyword}`, "duplicate-name");
    seen.add(key);
  }
  return problems;
}
