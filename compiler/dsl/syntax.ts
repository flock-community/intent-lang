// The syntax of dsl-lang (https://dsl-lang.io): calls with arguments and trailing blocks,
// `name(arguments) { statements }`. A port of its lexer and parser (language/…/syntax/Lexer.kt and
// Parser.kt of flock-community/dsl-lang), giving the values the `@flock/dsl-lang` package gives
// (`kind`, `range`, `source`), so the two read a file alike and one can stand in for the other.
// It never fails on what is in a script: what is wrong becomes a problem, the rest is still read.

export interface DslPosition {
  offset: number;
  line: number;
  column: number;
}
export interface DslRange {
  start: DslPosition;
  end: DslPosition;
}
interface Node {
  range: DslRange;
  source: string;
}
export interface DslString extends Node {
  kind: "string";
  value: string;
  raw: boolean;
}
export interface DslNumber extends Node {
  kind: "number";
  value: number | null;
}
export interface DslBoolean extends Node {
  kind: "boolean";
  value: boolean;
}
export interface DslNull extends Node {
  kind: "null";
  value: null;
}
export interface DslName extends Node {
  kind: "name";
  name: string;
}
export interface DslQualified extends Node {
  kind: "qualified";
  receiver: DslValue;
  selector: DslValue;
  path: string | null;
}
export interface DslArgument {
  name: string | null;
  value: DslValue;
  range: DslRange;
}
export interface DslCall extends Node {
  kind: "call";
  name: string;
  /** Where the name is: what a schema problem points at. */
  nameRange: DslRange;
  arguments: DslArgument[];
  /** Whether the call has parentheses: `strict` has none, `strict()` has. */
  parenthesized: boolean;
  block: DslBlock | null;
}
export interface DslBlock extends Node {
  kind: "block";
  statements: DslValue[];
}
export type DslValue = DslString | DslNumber | DslBoolean | DslNull | DslName | DslQualified | DslCall | DslBlock;
export interface DslComment extends Node {
  text: string;
  block: boolean;
}
export interface DslProblem {
  message: string;
  code: string;
  range: DslRange;
}
export interface DslFile {
  text: string;
  valid: boolean;
  statements: DslValue[];
  comments: DslComment[];
  problems: DslProblem[];
}

type Kind = "identifier" | "string" | "number" | "(" | ")" | "{" | "}" | "," | "." | "=" | ";" | "lineComment" | "blockComment" | "unknown" | "eof";
interface Token {
  kind: Kind;
  start: number;
  end: number;
  text: string;
  lineBreakBefore: boolean;
  value: string;
  terminated: boolean;
  raw: boolean;
}

const isLineBreak = (c: string | undefined) => c === "\n" || c === "\r";
const isDigit = (c: string | undefined) => c !== undefined && c >= "0" && c <= "9";
const isIdStart = (c: string | undefined) => c !== undefined && /[\p{L}_]/u.test(c);
const isIdPart = (c: string | undefined) => c !== undefined && /[\p{L}\p{Nd}_]/u.test(c);
const PUNCTUATION: Record<string, Kind> = { "(": "(", ")": ")", "{": "{", "}": "}", ",": ",", ".": ".", "=": "=", ";": ";" };

function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let offset = 0;
  let lineBreakBefore = false;
  const token = (kind: Kind, start: number, value?: string, terminated = true, raw = false): Token => {
    const t = text.slice(start, offset);
    return { kind, start, end: offset, text: t, lineBreakBefore, value: value ?? t, terminated, raw };
  };
  const escape = (): string => {
    const escaped = text[offset + 1];
    if (escaped === undefined || isLineBreak(escaped)) return (offset++, "\\");
    offset += 2;
    switch (escaped) {
      case "t": return "\t";
      case "b": return "\b";
      case "n": return "\n";
      case "r": return "\r";
      case "'": case '"': case "\\": case "$": return escaped;
      case "u": {
        const hex = text.slice(offset, offset + 4);
        if (/^[0-9a-fA-F]{4}$/.test(hex)) return ((offset += 4), String.fromCharCode(parseInt(hex, 16)));
        return "\\u";
      }
      default: return `\\${escaped}`;
    }
  };
  const skipNestedString = () => {
    offset++;
    while (offset < text.length && !isLineBreak(text[offset])) {
      if (text[offset] === '"') return void offset++;
      offset += text[offset] === "\\" ? 2 : 1;
    }
    offset = Math.min(offset, text.length);
  };
  const template = (): string => {
    const start = offset;
    offset += 2;
    let depth = 1;
    while (offset < text.length && !isLineBreak(text[offset])) {
      const c = text[offset];
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        offset++;
        break;
      } else if (c === '"') {
        skipNestedString();
        continue;
      }
      offset++;
    }
    return text.slice(start, offset);
  };
  const next = (): Token => {
    const start = offset;
    const c = text[offset];
    if (c === "/" && text[offset + 1] === "/") {
      while (offset < text.length && !isLineBreak(text[offset])) offset++;
      return token("lineComment", start);
    }
    if (c === "/" && text[offset + 1] === "*") {
      offset += 2;
      let depth = 1;
      while (offset < text.length) {
        if (text.startsWith("/*", offset)) (depth++, (offset += 2));
        else if (text.startsWith("*/", offset)) {
          offset += 2;
          if (--depth === 0) return token("blockComment", start);
        } else offset++;
      }
      return token("blockComment", start, undefined, false);
    }
    if (text.startsWith('"""', offset)) {
      offset += 3;
      const end = text.indexOf('"""', offset);
      if (end < 0) {
        offset = text.length;
        return token("string", start, text.slice(start + 3), false, true);
      }
      // Kotlin closes a raw string with the last three of a run of quotes
      let close = end;
      while (text[close + 3] === '"') close++;
      offset = close + 3;
      return token("string", start, text.slice(start + 3, close), true, true);
    }
    if (c === '"') {
      offset++;
      let value = "";
      while (offset < text.length) {
        const ch = text[offset];
        if (ch === '"') {
          offset++;
          return token("string", start, value);
        }
        if (isLineBreak(ch)) break;
        if (ch === "\\") value += escape();
        else if (ch === "$" && text[offset + 1] === "{") value += template();
        else (value += ch), offset++;
      }
      return token("string", start, value, false);
    }
    if (c === "`") {
      offset++;
      while (offset < text.length && text[offset] !== "`" && !isLineBreak(text[offset])) offset++;
      const name = text.slice(start + 1, offset);
      if (text[offset] === "`") {
        offset++;
        return token("identifier", start, name);
      }
      return token("identifier", start, name, false);
    }
    if (isIdStart(c)) {
      while (offset < text.length && isIdPart(text[offset])) offset++;
      return token("identifier", start);
    }
    if (isDigit(c)) {
      offset++;
      while (offset < text.length) {
        const ch = text[offset];
        if (isIdPart(ch)) offset++;
        else if (ch === "." && isDigit(text[offset + 1])) offset++;
        else break;
      }
      return token("number", start);
    }
    const code = text.codePointAt(offset)!;
    offset += code > 0xffff ? 2 : 1;
    return token(PUNCTUATION[c] ?? "unknown", start);
  };
  while (true) {
    while (offset < text.length) {
      const c = text[offset];
      if (isLineBreak(c)) lineBreakBefore = true;
      else if (c !== " " && c !== "\t" && c !== "\f") break;
      offset++;
    }
    if (offset >= text.length) {
      out.push({ kind: "eof", start: text.length, end: text.length, text: "", lineBreakBefore, value: "", terminated: true, raw: false });
      return out;
    }
    out.push(next());
    lineBreakBefore = false;
  }
}

/** A number as Kotlin writes it: `3`, `1_000`, `10L`, `0xFF`, `0b101`, `1.5`, `2.5f`, `1e3`; null for anything else (`15m`). */
function parseNumber(source: string): number | null {
  const s = source.replace(/_/g, "");
  if (/^0[xX][0-9a-fA-F]+[uU]?L?$/.test(s)) return parseInt(s.replace(/[uUL]+$/, "").slice(2), 16);
  if (/^0[bB][01]+[uU]?L?$/.test(s)) return parseInt(s.replace(/[uUL]+$/, "").slice(2), 2);
  if (/^\d+[uU]?L?$/.test(s)) return Number(s.replace(/[uUL]+$/, ""));
  if (/^\d+(\.\d+)?([eE]\d+)?[fF]?$/.test(s)) return Number(s.replace(/[fF]$/, ""));
  return null;
}

/** Parses the text of a script. Never throws: a script with mistakes gives the `problems`, and everything that could still be read. */
export function parseDsl(text: string): DslFile {
  const tokens = tokenize(text);
  const code = tokens.filter((t) => t.kind !== "lineComment" && t.kind !== "blockComment");
  const problems: DslProblem[] = [];
  let index = 0;

  // Offsets to lines and columns, both from 1.
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
  const position = (offset: number): DslPosition => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { offset, line: lo + 1, column: offset - lineStarts[lo] + 1 };
  };
  const range = (start: number, end: number): DslRange => ({ start: position(start), end: position(end) });
  const node = (start: number, end: number) => ({ range: range(start, end), source: text.slice(start, end) });
  const error = (start: number, end: number, message: string) => problems.push({ message, code: "syntax", range: range(start, end) });

  const current = () => code[index];
  const previous = () => code[Math.max(index - 1, 0)];
  const at = (kind: Kind) => current().kind === kind;
  const advance = () => {
    const t = current();
    if (index < code.length - 1) index++;
    return t;
  };
  const starts = (t: Token) => t.kind === "identifier" || t.kind === "string" || t.kind === "number" || t.kind === "{";
  const describe = (t: Token) => (t.kind === "eof" ? "end of file" : t.kind === "string" ? "string" : t.kind === "number" ? `number '${t.text}'` : `'${t.text}'`);
  const LITERALS = new Set(["true", "false", "null"]);

  type Parsed = { value: DslValue; start: number; end: number };

  function statements(inBlock: boolean): DslValue[] {
    const out: DslValue[] = [];
    // A statement ends at a line break or a semicolon: two on one line need a semicolon between them
    let separated = true;
    while (true) {
      const token = current();
      if (token.kind === "eof") return out;
      if (token.kind === "}") {
        if (inBlock) return out;
        error(token.start, token.end, "Unexpected '}': there is no '{' that it closes");
        advance();
        continue;
      }
      if (token.kind === ";") {
        advance();
        separated = true;
        continue;
      }
      if (!starts(token)) {
        error(token.start, token.end, `Unexpected ${describe(token)}`);
        advance();
        continue;
      }
      if (!separated && !token.lineBreakBefore) error(token.start, token.end, `Expected a line break or ';' before ${describe(token)}`);
      const e = expression();
      // A name on its own is a call that leaves out its parentheses
      if (e.value.kind === "name") out.push({ kind: "call", name: e.value.name, nameRange: e.value.range, arguments: [], parenthesized: false, block: null, ...node(e.start, e.end) });
      else out.push(e.value);
      separated = false;
    }
  }

  function expression(): Parsed {
    let e = primary();
    while (at(".")) {
      const dot = advance();
      if (!at("identifier")) {
        error(dot.start, dot.end, "Expected a name after '.'");
        break;
      }
      const selector = callOrName();
      const path = (v: DslValue): string | null => (v.kind === "name" ? v.name : v.kind === "qualified" ? v.path : null);
      const left = path(e.value);
      const right = selector.value.kind === "name" ? selector.value.name : null;
      e = { value: { kind: "qualified", receiver: e.value, selector: selector.value, path: left !== null && right !== null ? `${left}.${right}` : null, ...node(e.start, selector.end) }, start: e.start, end: selector.end };
    }
    return e;
  }

  function primary(): Parsed {
    const token = current();
    if (token.kind === "identifier") return callOrName();
    if (token.kind === "string") {
      advance();
      if (!token.terminated) error(token.start, token.end, token.raw ? "Missing '\"\"\"' to end the string" : "Missing '\"' to end the string");
      return { value: { kind: "string", value: token.value, raw: token.raw, ...node(token.start, token.end) }, start: token.start, end: token.end };
    }
    if (token.kind === "number") {
      advance();
      return { value: { kind: "number", value: parseNumber(token.text), ...node(token.start, token.end) }, start: token.start, end: token.end };
    }
    return block();
  }

  function callOrName(): Parsed {
    const token = advance();
    if (!token.terminated) error(token.start, token.end, "Missing '`' to end the name");
    // Kotlin starts the arguments on the same line as the name; a block may start on the next line
    const args = at("(") && !current().lineBreakBefore ? argumentList() : undefined;
    const lambda = at("{") ? block() : undefined;
    if (!args && !lambda) {
      const n = node(token.start, token.end);
      // `true`, `false` and `null` read as a name, but are a value (a name between backticks is a name)
      if (LITERALS.has(token.text)) return { value: token.text === "null" ? { kind: "null", value: null, ...n } : { kind: "boolean", value: token.text === "true", ...n }, start: token.start, end: token.end };
      return { value: { kind: "name", name: token.value, ...n }, start: token.start, end: token.end };
    }
    const end = lambda?.end ?? args!.end;
    return {
      value: { kind: "call", name: token.value, nameRange: range(token.start, token.end), arguments: args?.arguments ?? [], parenthesized: !!args, block: (lambda?.value as DslBlock | undefined) ?? null, ...node(token.start, end) },
      start: token.start,
      end,
    };
  }

  function argumentList(): { arguments: DslArgument[]; end: number } {
    advance();
    const args: DslArgument[] = [];
    const unclosed = () => {
      // A string that runs to the end of the line took the ')' with it, which its own error already says
      const p = previous();
      if (p.kind !== "string" || p.terminated) error(p.start, p.end, "Missing ')' to end the arguments of the call");
      return { arguments: args, end: p.end };
    };
    while (true) {
      if (at(")")) return { arguments: args, end: advance().end };
      if (at("eof") || at("}")) return unclosed();
      const a = argument();
      if (!a) {
        error(current().start, current().end, `Unexpected ${describe(current())} in the arguments`);
        advance();
        continue;
      }
      args.push(a);
      if (at(",")) advance();
      else if (at(")")) continue;
      // What follows on a new line is most likely the next statement, after a forgotten ')'
      else if (at("eof") || at("}") || current().lineBreakBefore) return unclosed();
      else error(current().start, current().end, `Expected ',' or ')' before ${describe(current())}`);
    }
  }

  function argument(): DslArgument | undefined {
    if (at("identifier") && code[Math.min(index + 1, code.length - 1)].kind === "=") {
      const name = advance();
      const equals = advance();
      if (!starts(current())) {
        error(equals.start, equals.end, "Expected a value after '='");
        return undefined;
      }
      const e = expression();
      return { name: name.value, value: e.value, range: range(name.start, e.end) };
    }
    if (!starts(current())) return undefined;
    const e = expression();
    return { name: null, value: e.value, range: range(e.start, e.end) };
  }

  function block(): Parsed {
    const open = advance();
    const inner = statements(true);
    if (at("}")) {
      const close = advance();
      return { value: { kind: "block", statements: inner, ...node(open.start, close.end) }, start: open.start, end: close.end };
    }
    error(open.start, open.end, "Missing '}' to close this block");
    const end = inner.length ? inner[inner.length - 1].range.end.offset : open.end;
    return { value: { kind: "block", statements: inner, ...node(open.start, end) }, start: open.start, end };
  }

  const top = statements(false);
  const comments: DslComment[] = tokens
    .filter((t) => t.kind === "lineComment" || t.kind === "blockComment")
    .map((t) => ({ text: (t.kind === "lineComment" ? t.text.slice(2) : t.text.slice(2, t.terminated ? -2 : undefined)).trim(), block: t.kind === "blockComment", ...node(t.start, t.end) }));
  return { text, valid: problems.length === 0, statements: top, comments, problems };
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
export function checkSchema(file: DslFile, schema: Schema): DslProblem[] {
  const problems: DslProblem[] = [];
  const allowedHere = (allowed: string[] | undefined) => (allowed === undefined ? "" : allowed.length ? `. Allowed here: ${allowed.join(", ")}` : ". Nothing is allowed here");
  const at1 = (r: DslRange): DslRange => ({ start: r.start, end: { ...r.start, offset: r.start.offset + 1, column: r.start.column + 1 } });
  const check = (statements: DslValue[], allowed: string[] | undefined, parent: string | undefined) => {
    for (const s of statements) {
      if (s.kind !== "call") {
        problems.push({ range: s.kind === "block" ? at1(s.range) : s.range, code: "unexpected-statement", message: `Expected a keyword${allowedHere(allowed)}` });
        continue;
      }
      const keyword = Object.hasOwn(schema.keywords, s.name) ? schema.keywords[s.name] : undefined;
      if (!keyword) problems.push({ range: s.nameRange, code: "unknown-keyword", message: `Unknown keyword '${s.name}'${allowedHere(allowed)}` });
      else if (allowed && !allowed.includes(s.name)) problems.push({ range: s.nameRange, code: "misplaced-keyword", message: `'${s.name}' is not allowed ${parent === undefined ? "at the top of the file" : `in '${parent}'`}${allowedHere(allowed)}` });
      if (keyword) {
        const written = (s.block?.statements ?? []).flatMap((c) => (c.kind === "call" ? [c] : []));
        const missing = (keyword.required ?? []).filter((r) => !written.some((c) => c.name === r));
        if (missing.length) problems.push({ range: s.nameRange, code: "missing-keyword", message: `'${s.name}' requires ${missing.map((m) => `'${m}'`).join(", ")} in its block` });
        const seen = new Set<string>();
        for (const c of written) {
          if (!(keyword.single ?? []).includes(c.name)) continue;
          if (seen.has(c.name)) problems.push({ range: c.nameRange, code: "repeated-keyword", message: `'${c.name}' may stand in '${s.name}' only once` });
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
