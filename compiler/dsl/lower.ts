// A spec is written in dsl-lang (`*.intent.dsl`): every statement is `keyword(arguments) { block }`, and
// `.dsl/intent.json` (schema.ts) says which keyword stands where. This module reads a spec and lowers it to
// the compiler's own lines, which parse.ts turns into the app: one statement for one line, so every
// diagnostic, source map and trace keeps the line of the spec. Those lines are never shown.
import type { Diagnostic } from "../ast.ts";
import { checkSchema, parseDsl, type DslArgument, type DslCall, type DslValue } from "./syntax.ts";
import { FAULTS, ROOTS, SCHEMA, STATES, USAGE } from "./schema.ts";

/** The language this compiler reads: a spec says it right after its purpose, `language(3)`. */
export const LANGUAGE = "3";

/**
 * What a spec with another number is told, once, on that line: this compiler reads one language. A language 2
 * spec gets the forms it most likely still has, each with its new form; the checker shows the rest once the
 * line says `language(3)`.
 */
export function otherLanguage(written: string): string {
  const reads = `this compiler reads language ${LANGUAGE}: \`language(${LANGUAGE})\``;
  if (!/^[12](\.\d+)?$/.test(written)) return `${reads}. \`language(${written})\` is no language it knows`;
  return (
    `${reads}. Language ${written} is no longer read, and nothing converts a spec. What a language 2 spec most likely still has, and its new form: ` +
    '(1) a component with state, a screen or handlers starts with a `contract { … }` block: its `param` lines move into it, each with its type and a sentence (`param(size, Int, "how many rows a page has", default = 5)`), next to what it `provides`, its `operation` lines and the elements it lists in `screen { … }`; an app calls an operation (`step("call @pager.goTo with page = 1")`) and never sets a component\'s state; ' +
    '(2) `uses(area.contract, as = alias) { testedWith("file") }` is `uses(area.contract, as = alias)` and, at the top of the app, `examplesWith { wire(alias, "file") }`; ' +
    '(3) a service that declares its own endpoints writes their signatures and its events in a `contract { … }` block, each with a sentence (`endpoint(createTicket, POST, "/tickets", "makes a ticket") { … }`), and their steps in `endpoint(createTicket) { … }` after it. ' +
    `Then write \`language(${LANGUAGE})\`: the checker shows the new form for every other old one`
  );
}

/** Is this text a spec? Its first statement is a root keyword with its name in parentheses: `app(Counter) {`. */
export function isDsl(src: string): boolean {
  return new RegExp(`^(?:\\s|//[^\\n]*|/\\*[\\s\\S]*?\\*/)*(?:${ROOTS.join("|")})\\s*\\(`).test(src);
}

/** A text as the compiler's lines write it. */
export const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t")}"`;

/**
 * A sentence as the compiler's lines write it. In a spec a sentence is a string, and a text inside it
 * stands between single quotes: `"set @toast to 'Reply sent'"`. A `'` opens a text at the start of the
 * sentence or after a space, `(`, `[`, `{`, `,`, `:` or `=`, and the text ends at the next `'` that no letter
 * or digit follows (so `that chore's @steps` and `'Don't stop'` read as they should). A text between
 * (escaped) double quotes is kept as it is.
 */
export function sentenceToCore(s: string): string {
  s = s.replace(/\s*\r?\n\s*/g, " ");
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      let j = i + 1;
      while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
      out += s.slice(i, j + 1);
      i = j;
    } else if (c === "'" && (i === 0 || /[\s(\[{,:=]/.test(s[i - 1]))) {
      let j = i + 1;
      while (j < s.length && !(s[j] === "'" && !/[A-Za-z0-9]/.test(s[j + 1] ?? ""))) j++;
      if (j >= s.length) out += c;
      else {
        out += q(s.slice(i + 1, j));
        i = j;
      }
    } else out += c;
  }
  return out;
}

const UPPER = /^[A-Z][A-Za-z0-9]*$/;

export function lower(src: string): { text: string; diagnostics: Diagnostic[]; fatal: boolean; columns: Map<number, number>; language?: string } {
  const file = parseDsl(src);
  const diagnostics: Diagnostic[] = [];
  const err = (v: { range: { start: { line: number; column: number } } } | undefined, message: string, code = "SYNTAX") =>
    diagnostics.push({ level: "error", code, line: v?.range.start.line ?? 1, col: v?.range.start.column ?? 1, message });
  // The parser may say one thing twice of one place: say it once.
  for (const p of file.problems.filter((p, i, all) => all.findIndex((o) => o.range.start.line === p.range.start.line && o.message === p.message) === i)) err(p, p.message);
  /** The column each line's statement starts at: where a diagnostic on that line points. */
  const columns = new Map<number, number>();
  if (file.problems.length) return { text: "", diagnostics, fatal: true, columns };
  // A spec of another language is not read: one error on its `language` line, and nothing else.
  {
    const root = file.statements[0];
    const line = root?.kind === "call" ? root.block?.statements.find((s): s is DslCall => s.kind === "call" && s.name === "language") : undefined;
    const written = line?.arguments.length === 1 && line.arguments[0].name === null ? line.arguments[0].value.source : undefined;
    if (line && written !== undefined && written !== LANGUAGE) {
      err(line, otherLanguage(written), "LANGUAGE");
      return { text: "", diagnostics, fatal: true, columns, language: written };
    }
  }
  // A word the language had: the statement that still writes it is told what stands in its place.
  const gone = new Map<number, string>();
  const findGone = (statements: DslValue[], parent?: DslCall) => {
    for (const s of statements) {
      if (s.kind !== "call") continue;
      if (s.name === "testedWith") {
        const alias = parent?.arguments.find((x) => x.name === "as")?.value;
        const file = s.arguments[0]?.value;
        gone.set(s.range.start.offset, `\`testedWith\` is not a word of the language: the module that answers a \`uses\` in the examples stands in the app's \`examplesWith\` block: \`examplesWith { wire(${alias?.kind === "name" ? alias.name : "alias"}, ${file?.kind === "string" ? file.source : '"path/to/service.intent.dsl"'}) }\``);
      }
      if (s.name === "function") {
        const pos = s.arguments.filter((x) => x.name === null).map((x) => x.value);
        const params = s.arguments.filter((x) => x.name !== null).map((x) => `param(${x.name}, ${x.value.source}) `);
        gone.set(s.range.start.offset, `\`function\` is not a word of the language: a platform's operation says what it gives in a sentence, with its params and the type it returns in its block: \`operation(${pos[0]?.kind === "name" ? pos[0].name : "name"}, "what it gives, in a sentence") { ${params.join("")}returns(${pos[1]?.source ?? "Type"}) }\``);
      }
      if (s.block) findGone(s.block.statements, s);
    }
  };
  findGone(file.statements);
  // The statements the schema does not allow are not lowered: one mistake, one error.
  const refused = new Set<number>();
  for (const p of checkSchema(file, SCHEMA)) {
    err(p, (p.code === "unknown-keyword" && gone.get(p.range.start.offset)) || p.message.replace(/'([^']*)'/g, "`$1`"));
    if (p.code !== "missing-keyword" && p.code !== "repeated-keyword") refused.add(p.range.start.offset);
  }
  const ok = (s: DslValue): s is DslCall => s.kind === "call" && !refused.has(s.range.start.offset) && !(s.block && refused.has(s.block.range.start.offset));

  const out: string[] = [];
  const emit = (s: DslValue, indent: number, text: string) => {
    const i = s.range.start.line - 1;
    if (out[i] !== undefined) return void err(s, "one statement per line: a statement starts on a line of its own");
    // A `#` outside a text would start a comment in the compiler's lines.
    let inStr = false;
    for (let k = 0; k < text.length; k++) {
      if (inStr && text[k] === "\\") k++;
      else if (text[k] === '"') inStr = !inStr;
      else if (text[k] === "#" && !inStr) return void err(s, "a `#` stands inside a text (`'Ticket #4'`), never in the words of a sentence");
    }
    out[i] = "  ".repeat(indent) + text;
    columns.set(i + 1, s.range.start.column);
  };

  // ---------------------------------------------------------------- arguments

  /** The arguments of one statement, read in order; `done` reports what is left over. */
  class Args {
    private pos: DslArgument[];
    private named: Map<string, DslArgument>;
    bad = false;
    readonly call: DslCall;
    constructor(call: DslCall) {
      this.call = call;
      this.pos = call.arguments.filter((a) => a.name === null);
      this.named = new Map(call.arguments.filter((a) => a.name !== null).map((a) => [a.name!, a]));
    }
    usage(): string {
      return `expected \`${USAGE[this.call.name] ?? this.call.name}\``;
    }
    fail(at: { range: DslCall["range"] } | undefined, what: string): undefined {
      if (!this.bad) err(at ?? this.call, `${what}: ${this.usage()}`);
      this.bad = true;
      return undefined;
    }
    /** The next argument by position. */
    next(): DslValue | undefined {
      return this.pos.shift()?.value;
    }
    need(what: string): DslValue | undefined {
      return this.next() ?? this.fail(this.call, `\`${this.call.name}\` needs ${what}`);
    }
    rest(): DslValue[] {
      return this.pos.splice(0).map((a) => a.value);
    }
    /** The arguments by position that are not read yet. */
    pos_(): DslArgument[] {
      return this.pos;
    }
    opt(name: string): DslValue | undefined {
      const a = this.named.get(name);
      this.named.delete(name);
      return a?.value;
    }
    /** Every named argument that is left: the params of a call, the fields of a record. */
    others(): { name: string; value: DslValue }[] {
      const xs = [...this.named.values()].map((a) => ({ name: a.name!, value: a.value }));
      this.named.clear();
      return xs;
    }
    done(): boolean {
      if (this.pos.length) this.fail(this.pos[0], `\`${this.call.name}\` has an argument too many`);
      for (const a of this.named.values()) this.fail(a, `\`${this.call.name}\` has no \`${a.name} =\``);
      return !this.bad;
    }
  }

  /** A name, plain or with dots (`pager.next`, `std.list`); a part that is not a name stands between backticks. */
  const name = (v: DslValue | undefined, a: Args, what = "a name"): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "name") return v.name;
    if (v.kind === "qualified" && v.path !== null) return v.path;
    return a.fail(v, `\`${v.source}\` is not ${what}`);
  };
  const str = (v: DslValue | undefined, a: Args, what = "a text"): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "string") return v.value;
    return a.fail(v, `\`${v.source}\` is not ${what} (between double quotes)`);
  };
  /** A sentence: one string, or more that read as one (a long sentence over several lines). */
  const sentence = (vs: (DslValue | undefined)[], a: Args): string | undefined => {
    const parts = vs.map((v) => str(v, a, "a sentence"));
    if (!parts.length || parts.some((p) => p === undefined)) return undefined;
    return sentenceToCore(parts.join(" ")).trim();
  };
  const num = (v: DslValue | undefined, a: Args, what = "a number"): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "number" && /^\d+(\.\d+)?$/.test(v.source)) return v.source;
    if (v.kind === "call" && v.name === "minus" && v.arguments.length === 1 && !v.block) {
      const n = num(v.arguments[0].value, a, what);
      return n === undefined ? undefined : `-${n}`;
    }
    return a.fail(v, `\`${v.source}\` is not ${what}`);
  };
  /** A duration: `250ms`, `30s`, `15m`, `2h`, `1d`. */
  const duration = (v: DslValue | undefined, a: Args): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "number" || v.kind === "name") return v.source;
    if (v.kind === "string") return v.value;
    return a.fail(v, `\`${v.source}\` is not a duration (\`30s\`, \`15m\`, \`2h\`, \`1d\`)`);
  };
  /** A type: `Text`, `List(Item)`, `Maybe(Int)`, `Map(Text)`, `ref(Ticket)`, `ref(Ticket, in = tickets)`. */
  const type = (v: DslValue | undefined, a: Args): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "name") return v.name;
    if (v.kind === "call" && !v.block) {
      const inner = new Args(v);
      const of = v.name === "ref" ? name(inner.next(), a, "a record") : type(inner.next(), a);
      const within = v.name === "ref" ? name(inner.opt("in"), a) : undefined;
      if (of !== undefined && !inner.pos_().length && !inner.others().length) {
        if (v.name === "List" || v.name === "Map") return `${v.name} ${of}`;
        // An optional list is `Maybe List T`: `List T or nothing` is a list of optional values.
        if (v.name === "Maybe") return /^(List|Map) /.test(of) ? `Maybe ${of}` : `${of} or nothing`;
        if (v.name === "ref") return `ref ${of}${within ? ` in ${within}` : ""}`;
      }
    }
    return a.fail(v, `\`${v.source}\` is not a type (\`Text\`, \`Int\`, \`Decimal\`, \`Bool\`, \`Date\`, \`DateTime\`, \`List(T)\`, \`Maybe(T)\`, \`Map(T)\`, \`ref(Record)\`, or the name of a record, choice or type)`);
  };
  /** A value: a text, a number, `true`, `false`, `nothing`, a choice value, `date("2026-01-05")`, `listOf(…)`, `recordOf(field = …)`. */
  const lit = (v: DslValue | undefined, a: Args, names = false): string | undefined => {
    if (!v) return undefined;
    switch (v.kind) {
      case "string": return q(v.value);
      case "number": return num(v, a);
      case "boolean": return String(v.value);
      case "null": return "nothing";
      case "name": if (names || v.name === "nothing" || UPPER.test(v.name)) return v.name; break;
      case "qualified": if (names && v.path !== null) return v.path; break;
      case "call": {
        if (v.block) break;
        if (v.name === "minus") return num(v, a);
        const inner = new Args(v);
        if (v.name === "date") {
          const d = str(inner.next(), a, "a day or a moment");
          return d !== undefined && inner.done() ? d : undefined;
        }
        if (v.name === "listOf") {
          const items = inner.rest().map((x) => lit(x, a, names));
          return items.some((x) => x === undefined) || !inner.done() ? undefined : `[${items.join(", ")}]`;
        }
        if (v.name === "recordOf") {
          const fields = inner.others().map((f) => ({ name: f.name, value: lit(f.value, a, names) }));
          if (fields.some((f) => f.value === undefined) || !inner.done()) return undefined;
          return fields.length ? `{ ${fields.map((f) => `${/^[a-z][A-Za-z0-9]*$/.test(f.name) ? f.name : q(f.name)} = ${f.value}`).join(", ")} }` : "{}";
        }
      }
    }
    return a.fail(v, `\`${v.source}\` is not a value (a "text", a number, \`true\`, \`false\`, \`nothing\`, a choice value, \`date("2026-01-05")\`, \`listOf(…)\` or \`recordOf(field = …)\`)`);
  };

  const kids = (s: DslCall) => (s.block?.statements ?? []).filter(ok);

  // ---------------------------------------------------------------- tables, bindings, fields

  /** `columns(a, b)` and `row(1, "x")` lines under a field or a binding: the rows of a list. */
  const table = (s: DslCall, indent: number) => {
    for (const c of kids(s)) {
      const a = new Args(c);
      if (c.name === "columns") {
        const cols = a.rest().map((x) => name(x, a));
        if (a.done() && cols.every((x) => x !== undefined)) emit(c, indent, cols.join(" | "));
      } else {
        const cells = a.rest().map((x) => lit(x, a));
        if (a.done() && cells.every((x) => x !== undefined)) emit(c, indent, cells.join(" | "));
      }
    }
  };
  /** `set(name, value…)`: a param's value, or with a block its rows. */
  const binding = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const n = name(a.need("the name it sets"), a);
    if (s.block) {
      if (n !== undefined && a.done()) emit(s, indent, `${n} = table`);
      return table(s, indent + 1);
    }
    const values = a.rest().map((x) => lit(x, a, true));
    if (!values.length) a.fail(s, "`set` needs a value");
    if (n !== undefined && a.done() && values.every((x) => x !== undefined)) emit(s, indent, `${n} = ${values.join(", ")}`);
  };
  /** `has(name, Type, default)`, with `key`, `stored` or `param` before it in the compiler's lines. */
  const field = (s: DslCall, indent: number, prefix = "", needsDefault = false) => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const t = type(a.need("a type"), a);
    const d = s.block ? "table" : lit(a.next(), a);
    if (needsDefault && d === undefined && !a.bad) return void err(s, `a value of the state needs a default: \`${s.name}(${n}, ${s.arguments[1]?.value.source}, …)\``);
    if (n !== undefined && t !== undefined && a.done()) emit(s, indent, `${prefix}${n}: ${t}${d !== undefined ? ` = ${d}` : ""}`);
    if (s.block) table(s, indent + 1);
  };
  /** `path(id, Int)`, `provides(caller, Text)`, `event(created, Ticket)`: a name and its type. */
  const typed = (s: DslCall, indent: number, prefix: string) => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const t = type(a.need("a type"), a);
    if (n !== undefined && t !== undefined && a.done()) emit(s, indent, `${prefix}${n}: ${t}`);
  };
  const param = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const tv = a.next();
    const t = tv ? type(tv, a) : undefined;
    const doc = str(a.opt("doc"), a);
    const dv = a.opt("default");
    const d = !dv ? undefined : dv.kind === "call" && dv.name === "listOf" && dv.arguments.length ? dv.arguments.map((x) => lit(x.value, a)).join(", ") : lit(dv, a, true);
    if (n !== undefined && a.done()) emit(s, indent, `param ${n}${t !== undefined ? `: ${t}` : ""}${doc !== undefined ? ` ${q(doc)}` : ""}${d !== undefined ? ` = ${d}` : ""}`);
  };

  // ---------------------------------------------------------------- bodies

  /** The steps of a handler, an endpoint or a job: `step("…")`, `if("…") { }`, `forEach(…) { }`, `answer("…")`, `stop`. */
  const body = (s: DslCall, indent: number) => {
    const a = new Args(s);
    switch (s.name) {
      case "step": case "answer": case "if": case "elseIf": {
        const text = sentence(a.rest(), a) ?? a.fail(s, `\`${s.name}\` needs its sentence`);
        if (text !== undefined && a.done()) emit(s, indent, `${{ step: "- ", answer: "answer ", if: "if ", elseIf: "else if " }[s.name]}${text}`);
        break;
      }
      case "else": if (a.done()) emit(s, indent, "else"); break;
      case "stop": if (a.done()) emit(s, indent, "stop"); break;
      case "forEach": {
        const x = name(a.need("the name of one item"), a);
        const lv = a.opt("in");
        const list = !lv ? a.fail(s, "`forEach` needs `in =`, the list") : lv.kind === "string" ? sentenceToCore(lv.value) : `@${name(lv, a)}`;
        const whose = a.opt("whose");
        const where = a.opt("where");
        const cond = whose ? sentence([whose], a) : where ? sentence([where], a) : undefined;
        if (x !== undefined && list !== undefined && a.done()) emit(s, indent, `for each @${x} in ${list}${cond !== undefined ? ` ${whose ? "whose" : "where"} ${cond}` : ""}`);
        break;
      }
    }
    if (s.name === "if" || s.name === "elseIf" || s.name === "else" || s.name === "forEach") for (const c of kids(s)) body(c, indent + 1);
  };

  // ---------------------------------------------------------------- example steps

  /** `row = 1`, `row = "#4"`, `of = list`, and for a list inside a row `inRow`, `inOf`: which row a step is about. */
  const rows = (a: Args): string => {
    const one = (r: DslValue | undefined, of: DslValue | undefined) => {
      if (!r) return of ? (a.fail(of, "`of =` goes with `row =`"), "") : "";
      const which = r.kind === "string" ? `with ${q(r.value)}` : num(r, a, "a row (a number, or the text in the row)");
      const list = name(of, a);
      return ` on row ${which}${list ? ` of ${list}` : ""}`;
    };
    return one(a.opt("row"), a.opt("of")) + one(a.opt("inRow"), a.opt("inOf"));
  };
  const CMP: Record<string, string> = { atLeast: "at least", atMost: "at most", above: "above", below: "below" };
  const step = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const out_ = (text: string | undefined) => {
      if (text !== undefined && a.done()) emit(s, indent, text);
    };
    const opt = (v: string | undefined, f: (x: string) => string) => (v === undefined ? "" : f(v));
    switch (s.name) {
      case "type": {
        const text = str(a.need("the text to type"), a);
        const into = name(a.opt("into") ?? a.fail(s, "`type` needs `into =`, the field"), a);
        return out_(text !== undefined && into !== undefined ? `type ${q(text)} into ${into}${rows(a)}` : undefined);
      }
      case "click": case "toggle": {
        const target = name(a.need("an element"), a);
        return out_(target !== undefined ? `${s.name} ${target}${rows(a)}` : undefined);
      }
      case "choose": {
        const v = a.need("the value to choose");
        const value = v?.kind === "string" ? q(v.value) : name(v, a, "a value");
        const target = name(a.opt("in") ?? a.fail(s, "`choose` needs `in =`, the select"), a);
        return out_(value !== undefined && target !== undefined ? `choose ${value} in ${target}${rows(a)}` : undefined);
      }
      case "press": {
        const key = name(a.need("a key"), a);
        return out_(key !== undefined ? `press ${key}${opt(name(a.opt("in"), a), (x) => ` in ${x}`)}` : undefined);
      }
      case "open": return out_(opt(str(a.need("an address"), a), (x) => `open ${q(x)}`) || undefined);
      case "snapshot": return out_(opt(str(a.need("a name"), a), (x) => `snapshot ${q(x)}`) || undefined);
      case "goBack": return out_("go back");
      case "restart": return out_("restart");
      case "size": return out_(opt(name(a.need("a size"), a), (x) => `size ${x}`) || undefined);
      case "tick": {
        const n = a.next();
        return out_(n ? opt(num(n, a), (x) => `tick ${x} times`) || undefined : "tick");
      }
      case "wait": return out_(opt(duration(a.need("a duration"), a), (x) => `wait ${x}`) || undefined);
      case "steerRandom": {
        const what = name(a.need("what is drawn"), a);
        if (what === "shuffle") {
          const order = name(a.need("`keeps` or `reverses`"), a);
          return out_(order === "keeps" || order === "reverses" ? `steer random shuffle ${order} order` : a.fail(s, "a shuffle `keeps` or `reverses` the order"));
        }
        if (what === "pick") return out_(opt(num(a.need("which item"), a), (x) => `steer random pick ${x}`) || undefined);
        const values = a.rest().map((x) => lit(x, a));
        if (!values.length) a.fail(s, "`steerRandom` needs the values to draw");
        return out_(what !== undefined && values.every((x) => x !== undefined) ? `steer random ${what} = ${values.join(", ")}` : undefined);
      }
      case "steer": {
        const api = name(a.need("the api"), a);
        const fault = name(a.need("a fault"), a);
        const times = a.next();
        const n = times ? num(times, a) : undefined;
        if (fault !== undefined && !Object.hasOwn(FAULTS, fault)) return void a.fail(s, `\`${fault}\` is not a fault (${Object.keys(FAULTS).join(", ")})`);
        return out_(api !== undefined && fault !== undefined ? `steer ${api} ${FAULTS[fault]}${n !== undefined ? ` ${n}` : ""}` : undefined);
      }
      case "given": {
        const n = name(a.need("a param"), a);
        const v = lit(a.need("its value"), a);
        return out_(n !== undefined && v !== undefined ? `given ${n} = ${v}` : undefined);
      }
      case "call": {
        const ep = name(a.need("an endpoint"), a);
        let as: string | undefined;
        const args: string[] = [];
        for (const o of a.rest()) {
          const inner = o.kind === "call" && !o.block ? new Args(o) : undefined;
          if (inner && o.kind === "call" && o.name === "as") as = str(inner.next(), a, "a caller");
          else if (inner && o.kind === "call" && o.name === "header") {
            const hn = name(inner.next(), a, "a header");
            const hv = lit(inner.next(), a);
            if (hn !== undefined && hv !== undefined) args.push(`header ${hn} = ${hv}`);
          } else a.fail(o, `\`${o.source}\` is not \`as("caller")\` or \`header(name, value)\``);
        }
        for (const p of a.others()) {
          // A value from an earlier answer: `id = createTicket.body.id`.
          const ref = (p.value.kind === "name" && !UPPER.test(p.value.name) && p.value.name !== "nothing") || p.value.kind === "qualified" ? name(p.value, a) : undefined;
          const v = ref !== undefined ? `{${ref}}` : lit(p.value, a);
          if (v !== undefined) args.push(`${p.name} = ${v}`);
        }
        return out_(ep !== undefined ? `call ${ep}${as !== undefined ? ` as ${q(as)}` : ""}${args.length ? ` with ${args.join(", ")}` : ""}` : undefined);
      }
      case "request": {
        const method = name(a.need("a method"), a);
        const path = str(a.need("a path"), a);
        const args: string[] = [];
        for (const o of a.rest()) {
          if (o.kind === "call" && !o.block && ["header", "query", "body"].includes(o.name)) {
            const inner = new Args(o);
            const n = name(inner.next(), a);
            const v = lit(inner.next(), a);
            if (n !== undefined && v !== undefined) args.push(`${o.name} ${n} = ${v}`);
          } else a.fail(o, `\`${o.source}\` is not \`header(name, value)\`, \`query(name, value)\` or \`body(name, value)\``);
        }
        return out_(method !== undefined && path !== undefined ? `request ${method} ${q(path)}${args.length ? ` with ${args.join(", ")}` : ""}` : undefined);
      }
      case "see": {
        const target = name(a.need("what to look at"), a);
        if (target === undefined) return;
        const every = name(a.opt("every"), a);
        const head = every !== undefined ? `see every row of ${every}: ${target}` : `see ${target}${rows(a)}`;
        const count = a.opt("rows");
        const tone = a.opt("tone");
        const v = a.next();
        if (count) {
          const cmp = count.kind === "call" && Object.hasOwn(CMP, count.name) ? count : undefined;
          const nv = cmp ? cmp.arguments[0]?.value : count;
          const n = nv?.kind === "name" ? nv.name : num(nv, a, "a number of rows");
          return out_(n !== undefined ? `${head} has ${cmp ? `${CMP[cmp.name]} ` : ""}${n} row${n === "1" && !cmp ? "" : "s"}` : undefined);
        }
        if (tone) {
          const t = name(tone, a, "a tone");
          return out_(t !== undefined ? `${head} has ${t === "none" ? "no tone" : `tone ${t}`}` : undefined);
        }
        if (!v) return void a.fail(s, "`see` needs what is there");
        if (v.kind === "call" && !v.block && Object.hasOwn(CMP, v.name)) {
          const x = v.arguments[0]?.value;
          const n = x && (x.kind === "name" || x.kind === "qualified") ? name(x, a) : num(x, a, "a number or an element");
          return out_(n !== undefined ? `${head} is ${CMP[v.name]} ${n}` : a.fail(v, `\`${v.name}\` needs a number or an element`));
        }
        if (v.kind === "name" && target !== "screen" && (STATES.includes(v.name) || v.name === "absent")) return out_(`${head} is ${v.name}`);
        const value = lit(v, a, target === "screen");
        return out_(value !== undefined ? `${head} = ${value}` : undefined);
      }
    }
  };

  // ---------------------------------------------------------------- elements

  const facts = (el: DslCall, c: DslCall, indent: number): boolean => {
    const a = new Args(c);
    switch (c.name) {
      case "visibleWhen": case "enabledWhen": {
        const text = sentence(a.rest(), a) ?? a.fail(c, `\`${c.name}\` needs its condition`);
        if (text !== undefined && a.done()) emit(c, indent, `${c.name === "visibleWhen" ? "visible" : "enabled"} when ${text}`);
        return true;
      }
      case "tone": {
        const t = name(a.need("a tone"), a);
        const w = a.opt("when");
        const when = w ? sentence([w], a) : undefined;
        if (t !== undefined && a.done()) emit(c, indent, `tone ${t}${when !== undefined ? ` when ${when}` : ""}`);
        return true;
      }
      case "look": {
        const text = str(a.need("the look, in words"), a);
        if (text !== undefined && a.done()) emit(c, indent, `look ${q(text)}`);
        return true;
      }
    }
    void el;
    return false;
  };
  /** `fill(body) { … }`: the app's own elements for a slot. */
  const fill = (c: DslCall, indent: number) => {
    const fa = new Args(c);
    const slot = name(fa.need("a slot"), fa);
    if (slot !== undefined && fa.done()) emit(c, indent, slot);
    for (const x of kids(c)) element(x, indent + 1);
  };
  /** The words of an element after `override ` or at the start of its line. */
  const element = (s: DslCall, indent: number, prefix = "") => {
    const a = new Args(s);
    const as = () => {
      const v = a.opt("as");
      const n = v ? name(v, a, "a presentation") : undefined;
      return n !== undefined ? ` as ${n}` : "";
    };
    if (s.name === "slot") {
      const n = name(a.need("a name"), a);
      const doc = a.next();
      const d = doc ? str(doc, a) : undefined;
      if (n !== undefined && a.done()) emit(s, indent, `${prefix}slot ${n}${d !== undefined ? ` ${q(d)}` : ""}`);
      for (const c of kids(s)) element(c, indent + 1);
      return;
    }
    if (s.name === "use") {
      const n = name(a.need("a name"), a);
      const comp = name(a.need("a component"), a);
      if (n !== undefined && comp !== undefined && a.done()) emit(s, indent, `${prefix}use ${n} = ${comp}`);
      for (const c of kids(s)) {
        if (c.name === "set") binding(c, indent + 1);
        else if (c.name === "fill") fill(c, indent + 1);
        else facts(s, c, indent + 1);
      }
      return;
    }
    let text: string | undefined;
    if (s.name === "heading") {
      const label = str(a.need("its text"), a);
      text = label !== undefined ? `heading ${q(label)}` : undefined;
    } else {
      const n = name(a.need("a name"), a);
      const lv = a.next();
      const label = lv ? str(lv, a, s.name === "text" ? "a template" : "a label") : undefined;
      const iv = a.opt("is");
      const is = iv ? sentence([iv], a) : undefined;
      if (s.name === "list") {
        const of = name(a.opt("of") ?? a.fail(s, "`list` needs `of =`, what a row is"), a);
        text = n !== undefined && of !== undefined ? `list ${n} of ${of}${is !== undefined ? ` = ${is}` : ""}` : undefined;
      } else {
        const fv = s.name === "select" ? a.opt("from") : undefined;
        const from = fv ? name(fv, a) : undefined;
        const shown = s.name === "text" ? (label !== undefined ? ` = ${q(label)}` : "") : label !== undefined ? ` ${q(label)}` : "";
        if (s.name === "button" && n !== undefined && label === undefined && is === undefined) a.fail(s, "a button needs a label");
        text = n !== undefined ? `${s.name} ${n}${shown}${from !== undefined ? ` from ${from}` : ""}${is !== undefined ? ` = ${is}` : ""}` : undefined;
      }
    }
    const presentation = as();
    if (text !== undefined && a.done()) emit(s, indent, `${prefix}${text}${presentation}`);
    for (const c of kids(s)) if (!facts(s, c, indent + 1)) element(c, indent + 1);
  };

  // ---------------------------------------------------------------- blocks

  /** The blocks an app and a component share: state, derive, screen, on, always, rules, example. */
  const block = (s: DslCall, indent: number, prefix = ""): boolean => {
    const a = new Args(s);
    switch (s.name) {
      case "state":
        if (a.done()) emit(s, indent, "state");
        for (const c of kids(s)) field(c, indent + 1, c.name === "stored" ? "stored " : "", true);
        return true;
      case "derive":
        if (a.done()) emit(s, indent, "derive");
        for (const c of kids(s)) derived(c, indent + 1);
        return true;
      case "screen": {
        const nv = a.next();
        const n = nv ? name(nv, a) : undefined;
        const path = nv ? str(a.need("a path"), a) : undefined;
        if (a.done() && (!nv || (n !== undefined && path !== undefined))) emit(s, indent, nv ? `screen ${n} ${q(path!)}` : "screen");
        for (const c of kids(s)) c.name === "path" ? typed(c, indent + 1, "path ") : element(c, indent + 1);
        return true;
      }
      case "on": {
        const verb = name(a.need("what happens (`click`, `type`, `tick`, …)"), a);
        const tv = a.next();
        const target = tv ? name(tv, a) : undefined;
        if (verb !== undefined && a.done()) emit(s, indent, `${prefix}on ${verb}${target !== undefined ? ` ${target}` : ""}`);
        for (const c of kids(s)) body(c, indent + 1);
        return true;
      }
      case "always":
        if (a.done()) emit(s, indent, "always");
        for (const c of kids(s)) c.name === "rule" ? rule(c, indent + 1) : step(c, indent + 1);
        return true;
      case "rules": {
        const by = a.opt("by");
        const who = by ? name(by, a) : undefined;
        if (a.done()) emit(s, indent, `rules${who !== undefined ? ` by ${who}` : ""}`);
        for (const c of kids(s)) rule(c, indent + 1);
        return true;
      }
      case "example": {
        const n = str(a.need("a name"), a);
        if (n !== undefined && a.done()) emit(s, indent, `example ${q(n)}`);
        for (const c of kids(s)) step(c, indent + 1);
        return true;
      }
    }
    return false;
  };
  const rule = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const text = sentence(a.rest(), a) ?? a.fail(s, "`rule` needs its sentence");
    if (text !== undefined && a.done()) emit(s, indent, `- ${text}`);
  };
  /** `let(name, "sentence")`, or with its type: `let(total, Decimal, "the sum of …")`. */
  const derived = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const all = a.rest();
    const t = all.length && all[0].kind !== "string" ? type(all.shift(), a) : undefined;
    const text = sentence(all, a) ?? a.fail(s, "`let` needs its sentence");
    if (n !== undefined && text !== undefined && a.done()) emit(s, indent, `${n}${t !== undefined ? `: ${t}` : ""} = ${text}`);
  };
  /** A port with its type and its sentence: `param(size, Int, "how many rows a page has", default = 5)`, `provides(…)`, `event(…)`. */
  const port = (c: DslCall, indent: number) => {
    const a = new Args(c);
    const n = name(a.need("a name"), a);
    const t = type(a.need("its type"), a);
    const doc = str(a.need("a sentence that says what it means"), a, "a sentence");
    const dv = c.name === "param" ? a.opt("default") : undefined;
    const d = !dv ? undefined : dv.kind === "call" && dv.name === "listOf" && dv.arguments.length ? dv.arguments.map((x) => lit(x.value, a)).join(", ") : lit(dv, a, true);
    if (n !== undefined && t !== undefined && doc !== undefined && a.done()) emit(c, indent, `${c.name} ${n}: ${t} ${q(doc)}${d !== undefined ? ` = ${d}` : ""}`);
  };
  /**
   * One statement of a component's contract (its `contract` block, or a contract of its own): a port, the `screen`
   * list of the elements examples may drive, or its proof (`always` checks and examples). False for anything else.
   */
  const contractPort = (c: DslCall, indent: number): boolean => {
    if (c.name === "param" || c.name === "provides" || c.name === "event") port(c, indent);
    else if (c.name === "operation") {
      const a = new Args(c);
      const n = name(a.need("a name"), a);
      const doc = str(a.need("a sentence that says what it does"), a, "a sentence");
      if (n !== undefined && doc !== undefined && a.done()) emit(c, indent, `operation ${n} ${q(doc)}`);
      for (const x of kids(c)) {
        if (x.name === "param") typed(x, indent + 1, "param ");
        else if (x.name === "returns" || x.name === "answers") err(x, `an operation of a component is done at once and gives nothing back, so far: \`${x.name}\` is not there yet`, "NOT_YET");
        else err(x, `in the contract an operation holds its params (\`param(page, Int)\`); what it does stands in the body: \`operation(${n ?? "name"}) { … }\``);
      }
    } else if (c.name === "screen") {
      if (new Args(c).done()) emit(c, indent, "screen");
      for (const x of kids(c)) {
        const a = new Args(x);
        const n = x.name === "heading" || x.name === "use" ? a.fail(x, `the contract's \`screen\` lists elements by kind and name (\`button(next)\`), and slots (\`slot(body)\`)`) : name(a.need("the element's name"), a);
        if (x.block || a.pos_().length || a.others().length) a.fail(x, `the contract's \`screen\` gives an element only its kind and its name: \`${x.name}(${n ?? "name"})\`; what it shows stands in the body`);
        if (n !== undefined && a.done()) emit(x, indent + 1, `${x.name} ${n}`);
      }
    } else if (c.name === "always" || c.name === "example") block(c, indent); // its proof: they name ports and listed elements only
    else return false;
    return true;
  };
  /** The `contract` block of a component: its ports, the elements examples may drive, and the `always` checks and examples that prove it. */
  const contractBlock = (s: DslCall, indent: number) => {
    if (new Args(s).done()) emit(s, indent, "contract");
    for (const c of kids(s))
      if (!contractPort(c, indent + 1)) err(c, `\`${c.name}\` is not a port: the \`contract\` of a component holds \`param\`, \`provides\`, \`operation\`, \`event\` and \`screen\`, then its \`always\` checks and its examples`);
  };
  const component = (s: DslCall, indent: number, prefix = "") => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const lv = a.next();
    const look = lv ? str(lv, a, "a look") : undefined;
    const ov = a.opt("of");
    const of = !ov ? undefined : ov.kind === "call" && ov.name === "listOf" ? ov.arguments.map((x) => name(x.value, a)).join(", ") : name(ov, a);
    const bv = a.opt("as");
    const base = bv ? name(bv, a, "a presentation") : undefined;
    if (n !== undefined && a.done()) emit(s, indent, `${prefix}component ${n}${of !== undefined ? ` of ${of}` : ""}${base !== undefined ? ` as ${base}` : ""}${look !== undefined ? ` ${q(look)}` : ""}`);
    for (const c of kids(s)) {
      if (c.name === "look") {
        const la = new Args(c);
        const text = str(la.need("the look, in words"), la);
        if (text !== undefined && la.done()) emit(c, indent + 1, q(text));
      } else if (c.name === "contract") contractBlock(c, indent + 1);
      else if (c.name === "implements") {
        // The contract stands in a file of its own: this line takes the place of the `contract` block.
        const ia = new Args(c);
        const first = c.arguments[0]?.value;
        if (first?.kind === "string") ia.fail(c, "`implements` takes a contract's name, not a file: `implements(area.name)`. A contract lives in `lib/<area>/<name>.intent.dsl` and starts with `contract(area.name)`");
        else {
          const cn = name(ia.need("a contract"), ia);
          if (cn !== undefined && ia.done()) emit(c, indent + 1, `implements ${cn}`);
        }
      } else if (c.name === "param") param(c, indent + 1); // outside the contract: the checker says where it goes
      else if (c.name === "operation") {
        // What an operation does: the statements of a handler. Its sentence and its params stand in the contract.
        const oa = new Args(c);
        const on = name(oa.need("the operation's name"), oa);
        if (oa.pos_().length) oa.fail(oa.pos_()[0].value, "in the body an operation has only its name (its sentence and its params stand in the `contract` block)");
        if (on !== undefined && oa.done()) emit(c, indent + 1, `operation ${on}`);
        for (const x of kids(c)) {
          if (x.name === "param" || x.name === "returns" || x.name === "answers") err(x, `\`${x.name}\` stands in the operation's line of the \`contract\` block; here stand its steps`);
          else body(x, indent + 2);
        }
      } else if (c.name === "examplesWith") {
        // What the component's examples run with: sample records and choices, the host's state, the params and the slots.
        if (new Args(c).done()) emit(c, indent + 1, "examples with");
        for (const x of kids(c)) {
          if (x.name === "wire") err(x, WIRE_HERE);
          else if (x.name === "set") binding(x, indent + 2);
          else if (x.name === "has" || x.name === "stored") field(x, indent + 2, x.name === "stored" ? "stored " : "");
          else if (x.name === "fill") fill(x, indent + 2);
          else top(x, indent + 2);
        }
      } else block(c, indent + 1);
    }
  };

  // ---------------------------------------------------------------- the top of a spec

  /** What the file is: `app`, `bundle`, `contract`, `layer` or `platform`. */
  let rootKind = "";
  /** The contract an app implements, when it says so: its endpoints' signatures and its events come from there. */
  let implemented: string | undefined;
  const WIRE_HERE = "`wire` names the module that answers a `uses` of an app: it stands in the `examplesWith` block at the top of the app";
  const top = (s: DslCall, d = 0) => {
    if (block(s, d)) return;
    const a = new Args(s);
    const say = (text: string | undefined) => {
      if (text !== undefined && a.done()) emit(s, d, text);
    };
    switch (s.name) {
      case "language": {
        // (A spec with another number never comes here: it is not read at all.)
        const v = a.need("the number of the language");
        if (v && v.source !== LANGUAGE) return void a.fail(v, `a spec says \`language(${LANGUAGE})\``);
        return say(v ? `language ${LANGUAGE}` : undefined);
      }
      case "profile": case "extends": case "implements": {
        const first = s.arguments[0]?.value;
        // A file where a contract's name belongs: say where a contract lives.
        if (s.name === "implements" && first?.kind === "string") {
          a.fail(s, "`implements` takes a contract's name, not a file: `implements(area.name)`. A contract lives in `lib/<area>/<name>.intent.dsl` and starts with `contract(area.name)`");
          return;
        }
        const n = name(a.need("a name"), a);
        return say(n !== undefined ? `${s.name} ${n}` : undefined);
      }
      case "import": {
        const n = name(a.need("a bundle, or one name of it"), a);
        const av = a.opt("as");
        const as = av ? name(av, a) : undefined;
        return say(n !== undefined ? `import ${n}${as !== undefined ? ` as ${as}` : ""}` : undefined);
      }
      case "uses": {
        const first = s.arguments[0]?.value;
        if (first?.kind === "string") {
          // A path in lib/ names the contract it would be.
          const m = /(?:^|\/)lib\/(.+?)\.intent\.dsl$/.exec(first.value);
          a.fail(s, `\`uses\` takes a contract's name, not a file: \`uses(${m ? m[1].split("/").join(".") : "area.name"}, as = alias)\`. A contract lives in \`lib/<area>/<name>.intent.dsl\``);
          return;
        }
        const contract = name(a.need("a contract"), a);
        const alias = name(a.opt("as") ?? a.fail(s, `\`uses\` needs the name you call the contract by: \`uses(${first?.source ?? "area.name"}, as = alias)\``), a);
        const ov = a.opt("only");
        const only = !ov ? undefined : ov.kind === "call" && ov.name === "listOf" ? ov.arguments.map((x) => name(x.value, a)).join(", ") : name(ov, a);
        say(contract !== undefined && alias !== undefined ? `uses ${contract} as ${alias}${only !== undefined ? ` only ${only}` : ""}` : undefined);
        for (const c of kids(s)) {
          const ca = new Args(c);
          const l = name(ca.need("a layer"), ca);
          if (l !== undefined && ca.done()) emit(c, 1, `through ${l}`);
          for (const b of kids(c)) binding(b, 2);
        }
        return;
      }
      case "behind": {
        const alias = name(a.need("a name"), a);
        const layer = name(a.need("a layer"), a);
        say(alias !== undefined && layer !== undefined ? `layer ${alias} = ${layer}` : undefined);
        for (const c of kids(s)) binding(c, 1);
        return;
      }
      case "sizes": {
        const all = a.rest().map((x) => name(x, a, "a size"));
        return say(all.every((x) => x !== undefined) ? `sizes ${all.join(" | ")}` : undefined);
      }
      case "examplesStartAt": {
        const d = str(a.need("a day or a moment"), a);
        return say(d !== undefined ? `examples start at ${d}` : undefined);
      }
      case "clock": {
        const d = duration(a.need("a duration"), a);
        return say(d !== undefined ? `clock every ${d}` : undefined);
      }
      case "every": {
        const d = duration(a.need("a duration"), a);
        say(d !== undefined ? `every ${d}` : undefined);
        for (const c of kids(s)) body(c, 1);
        return;
      }
      case "everyEndpoint":
        a.done();
        for (const c of kids(s)) answers(c, 0, "every endpoint ");
        return;
      case "event":
        // A service's events stand in its contract: the `contract` block, or the contract it implements.
        if (rootKind === "app" && implemented === undefined) err(s, `an event stands in the app's \`contract\` block, with its sentence: \`contract { event(${s.arguments.slice(0, 2).map((x) => x.value.source).join(", ") || "name, Type"}, "what happened, in a sentence") }\``);
        return event(s, 0, rootKind === "contract");
      case "endpoint": return endpoint(s, 0, rootKind === "contract" ? "contract" : "app");
      case "contract":
        if (rootKind === "app") return serviceContract(s);
        if (rootKind === "layer") return layerContract(s);
        return void err(s, "a `contract` block stands in a component, at the top of a service (`profile(api)`) or in a layer");
      case "access":
        say("access");
        for (const c of kids(s)) {
          if (c.name === "rule") rule(c, 1);
          else {
            const ca = new Args(c);
            const list = name(ca.need("the list of grants"), ca);
            if (list !== undefined && ca.done()) emit(c, 1, `roles = ${list}`);
          }
        }
        return;
      case "refined": return refined(s, a);
      case "record": {
        const n = name(a.need("a name"), a);
        say(n !== undefined ? `record ${n}` : undefined);
        for (const c of kids(s)) field(c, d + 1, c.name === "key" ? "key " : "");
        return;
      }
      case "choice": case "union": {
        const n = name(a.need("a name"), a);
        const by = s.name === "union" ? a.opt("by") : undefined;
        const tag = by ? name(by, a) : undefined;
        const values = a.rest().map((v) => {
          if (v.kind === "name") return v.name;
          if (v.kind === "call" && !v.block) {
            const va = new Args(v);
            const lv = va.next();
            const label = lv ? str(lv, a, "a label") : undefined;
            const wv = va.opt("wire");
            const wire = wv ? str(wv, a, "a wire name") : undefined;
            if (!va.pos_().length && !va.others().length) return `${v.name}${label !== undefined ? ` ${q(label)}` : ""}${wire !== undefined ? ` = ${q(wire)}` : ""}`;
          }
          return a.fail(v, `\`${v.source}\` is not a value: \`Name\`, \`Name("label")\` or \`Name("label", wire = "name")\``);
        });
        return say(n !== undefined && values.every((x) => x !== undefined) ? `${s.name} ${n}${tag !== undefined ? ` by ${tag}` : ""}: ${values.join(" | ")}` : undefined);
      }
      case "design":
        say("design");
        for (const c of kids(s)) {
          const ca = new Args(c);
          if (c.name === "look") {
            const text = str(ca.need("the look, in words"), ca);
            if (text !== undefined && ca.done()) emit(c, 1, `look ${q(text)}`);
          } else {
            const key = c.name === "color" ? name(ca.need("a role"), ca) : c.name;
            const value = name(ca.need("a value"), ca);
            if (key !== undefined && value !== undefined && ca.done()) emit(c, 1, `${key}: ${value}`);
          }
        }
        return;
      case "component": return component(s, 0);
      case "operation": {
        if (rootKind === "app") {
          // A private operation of the app: steps its handlers and endpoints share, expanded where they are called.
          const on = name(a.need("the operation's name"), a);
          if (a.pos_().length) a.fail(a.pos_()[0].value, `a private operation of an app has only its name: \`operation(${on ?? "name"}) { … }\` (a param is what its steps name as "the given @name")`);
          if (on !== undefined && a.done()) emit(s, d, `operation ${on}`);
          for (const x of kids(s)) {
            if (x.name === "param" || x.name === "returns" || x.name === "answers") err(x, `\`${x.name}\` is not there in a private operation: what a caller gives is what its steps name as "the given @name", and it gives nothing back`);
            else body(x, d + 1);
          }
          return;
        }
        if (rootKind !== "platform") return void err(s, "an `operation` belongs to a component (its line in the `contract` block, and `operation(name) { … }` in the body) or to an app (`operation(name) { … }`, private to it)");
        // A platform's operation: its sentence, its params, and the type it gives at once. What it does is the installation's code.
        const n = name(a.need("a name"), a);
        const doc = str(a.need("a sentence that says what it gives"), a, "a sentence");
        if (n === undefined || doc === undefined || !a.done()) return; // its block says nothing without its line
        emit(s, d, `operation ${n} ${q(doc)}`);
        for (const x of kids(s)) {
          if (x.name === "param") typed(x, 1, "param ");
          else if (x.name === "returns") {
            const xa = new Args(x);
            const t = type(xa.need("a type"), xa);
            if (t !== undefined && xa.done()) emit(x, 1, `returns ${t}`);
          } else if (x.name === "answers") emit(x, 1, "answers"); // the checker says it is not there yet
          else err(x, `a platform's operation holds its params and the type it gives (\`param(text, Text)\`, \`returns(Text)\`); what it does is the installation's code`);
        }
        return;
      }
      case "param": return param(s, 0);
      case "provides": return typed(s, 0, "provides ");
      case "beforeEveryRequest": case "afterEveryAnswer": case "beforeEveryCall":
        say({ beforeEveryRequest: "before every request", afterEveryAnswer: "after every answer", beforeEveryCall: "before every call" }[s.name]);
        for (const c of kids(s)) body(c, 1);
        return;
      case "actsAs": {
        const [header, secret, list, owner] = ["header", "secret", "in", "owner"].map((k) => name(a.opt(k) ?? a.fail(s, `\`actsAs\` needs \`${k} =\``), a));
        return say(header !== undefined && secret !== undefined && list !== undefined && owner !== undefined ? `acts as @caller with header @${header} = the @${secret} of the key in @${list} whose @${owner} is @caller` : undefined);
      }
      case "examplesWith":
        say("examples with");
        for (const c of kids(s)) {
          if (rootKind === "app") {
            // An app's examples run with the modules that answer its `uses`.
            if (c.name !== "wire") {
              err(c, `at the top of an app \`examplesWith\` holds \`wire(alias, "path/to/service.intent.dsl")\` lines, so far: \`${c.name}\` is not there yet`, "NOT_YET");
              continue;
            }
            const ca = new Args(c);
            const alias = name(ca.need("the name a `uses` gives its contract"), ca);
            const file = str(ca.need("the file of the module that answers it"), ca, "a file");
            if (alias !== undefined && file !== undefined && ca.done()) emit(c, 1, `wire ${alias} ${q(file)}`);
          } else if (c.name === "wire") err(c, WIRE_HERE);
          else binding(c, 1);
        }
        return;
      case "override": {
        a.done();
        const [c, ...more] = kids(s);
        if (!c || more.length) return void err(more[0] ?? s, "`override` holds exactly one statement: an element, `let(…)`, `has(…)`, `on(…) { }` or `component(…) { }`");
        if (c.name === "let") (emit(s, 0, "override derive"), derived(c, 1));
        else if (c.name === "has") (emit(s, 0, "override state"), field(c, 1));
        else if (c.name === "on") block(c, 0, "override ");
        else if (c.name === "component") component(c, 0, "override ");
        else element(c, 0, "override ");
        return;
      }
      case "addTo": {
        const into = name(a.need("a section"), a);
        const av = a.opt("after");
        const after = av ? name(av, a) : undefined;
        say(into !== undefined ? `add to ${into}${after !== undefined ? ` after ${after}` : ""}` : undefined);
        for (const c of kids(s)) element(c, 1);
        return;
      }
      case "dropElement": return say(((n) => (n !== undefined ? `drop element ${n}` : undefined))(name(a.need("an element"), a)));
      case "dropExample": return say(((n) => (n !== undefined ? `drop example ${q(n)}` : undefined))(str(a.need("an example's name"), a)));
      case "dropHandler": {
        const verb = name(a.need("what happens"), a);
        const target = name(a.need("an element"), a);
        return say(verb !== undefined && target !== undefined ? `drop on ${verb} ${target}` : undefined);
      }
    }
  };
  /** `event(ticketCreated, Ticket, "a ticket was created, by anyone")`: what a service announces, and in its contract what that means. */
  const event = (s: DslCall, indent: number, port: boolean) => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const t = type(a.need("its type"), a);
    const dv = a.next();
    const doc = dv ? str(dv, a, "a sentence") : undefined;
    // A port has a sentence: the contract is all its user gets to read.
    if (port && !dv && n !== undefined && t !== undefined) err(s, `event \`${n}\` needs its sentence: what happened, as the one who hears it reads it: \`event(${n}, ${s.arguments[1].value.source}, "what happened, in a sentence")\``);
    if (n !== undefined && t !== undefined && a.done()) emit(s, indent, `event ${n}: ${t}${doc !== undefined ? ` ${q(doc)}` : ""}`);
  };
  /**
   * An endpoint. In a contract: its signature (`endpoint(createTicket, POST, "/tickets", "makes a ticket") { body(…) answers(…) }`),
   * with its sentence. In the body of a service: `endpoint(createTicket) { … }`, what it does.
   */
  const endpoint = (s: DslCall, indent: number, where: "contract" | "block" | "app") => {
    const a = new Args(s);
    const n = name(a.need("a name"), a);
    const mv = a.next();
    const method = mv ? name(mv, a, "a method") : undefined;
    const path = mv ? str(a.need("a path"), a) : undefined;
    const dv = mv ? a.next() : undefined;
    const doc = dv ? str(dv, a, "a sentence") : undefined;
    const known = n !== undefined && method !== undefined && path !== undefined;
    if (where !== "app" && mv && !dv && known)
      err(s, `endpoint \`${n}\` needs its sentence: what it does, as the one who calls it reads it: \`endpoint(${n}, ${method}, ${q(path)}, "what it does, in a sentence") { … }\``);
    // In an app the signature stands in its contract (the `contract` block, or the contract it implements); the body has the steps.
    // (In an app that implements a contract of another file, the one that merges the two says so.)
    if (where === "app" && rootKind === "app" && mv && known && implemented === undefined)
      err(s, `the method, path, params and answers of endpoint \`${n}\` stand in the app's \`contract\` block, with its sentence, and its steps stay here under its name: \`contract { endpoint(${n}, ${method}, ${q(path)}, "what it does, in a sentence") { … } }\`, then \`endpoint(${n}) { … }\``);
    if (where === "block" && !mv && n !== undefined) {
      err(s, `in the \`contract\` block an endpoint has its method, its path and its sentence: \`endpoint(${n}, POST, "/path", "what it does, in a sentence") { … }\`; its steps stand in \`endpoint(${n}) { … }\`, after the block`);
      return;
    }
    if (n !== undefined && (!mv || (method !== undefined && path !== undefined)) && a.done()) emit(s, indent, `endpoint ${n}${mv ? ` ${method} ${q(path!)}` : ""}${doc !== undefined ? ` ${q(doc)}` : ""}`);
    for (const c of kids(s)) {
      if (where === "block" && !["path", "query", "body", "answers", "returns", "effect", "undoneBy"].includes(c.name))
        err(c, `in the \`contract\` block an endpoint holds its params and its answers (\`body(…)\`, \`answers(…)\`); what happens stands in its body, after the block: \`endpoint(${n ?? "name"}) { … }\``);
      else endpointLine(c, indent + 1);
    }
  };
  /** The `contract` block of a service: its events and the signatures of its endpoints, each with its sentence. */
  const serviceContract = (s: DslCall) => {
    if (new Args(s).done()) emit(s, 0, "contract");
    for (const c of kids(s)) {
      if (c.name === "event") event(c, 1, true);
      else if (c.name === "endpoint") endpoint(c, 1, "block");
      else err(c, `\`${c.name}\` is not a port: the \`contract\` block of a service holds its events and its endpoints' signatures, each with its sentence: \`event(name, Type, "…")\`, \`endpoint(name, METHOD, "/path", "…") { body(…) answers(…) }\``);
    }
  };
  /** The `contract` block of a layer: the params an app sets and what the layer hands to every endpoint, each with its type and its sentence. */
  const layerContract = (s: DslCall) => {
    if (new Args(s).done()) emit(s, 0, "contract");
    for (const c of kids(s)) {
      if (c.name === "param" || c.name === "provides") port(c, 1);
      else err(c, `\`${c.name}\` is not a port: the \`contract\` block of a layer holds \`param(name, Type, "what it means", default = value)\` and \`provides(name, Type, "what it hands to every endpoint")\``);
    }
  };
  const answers = (s: DslCall, indent: number, prefix = "") => {
    const a = new Args(s);
    const status = num(a.need("a status"), a, "a status");
    const tv = a.next();
    const t = tv ? type(tv, a) : undefined;
    if (status !== undefined && a.done()) emit(s, indent, `${prefix}answers ${status}${t !== undefined ? ` ${t}` : ""}`);
  };
  const endpointLine = (s: DslCall, indent = 1) => {
    const a = new Args(s);
    switch (s.name) {
      case "path": case "query": case "body": return typed(s, indent, `${s.name} `);
      case "answers": return answers(s, indent);
      case "returns": {
        const t = type(a.need("a type"), a);
        if (t !== undefined && a.done()) emit(s, indent, `returns ${t}`);
        return;
      }
      case "effect": {
        const kind = name(a.need("`external`"), a);
        const ov = a.opt("of");
        const of = ov ? name(ov, a) : undefined;
        if (kind !== undefined && a.done()) emit(s, indent, `effect ${kind}${of !== undefined ? ` of @${of}` : ""}`);
        return;
      }
      case "undoneBy": {
        const ep = name(a.need("an endpoint"), a);
        const args = a.others().map((p) => ({ name: p.name, value: str(p.value, a, "a reference (`\"@charge.body.id\"`)") }));
        if (ep !== undefined && a.done() && args.every((x) => x.value !== undefined)) emit(s, indent, `undone by ${ep}${args.length ? ` with ${args.map((x) => `${x.name} = ${x.value}`).join(", ")}` : ""}`);
        return;
      }
      default: return body(s, indent);
    }
  };
  /** `refined(Email, Text, matching = "…")`: a base type with a rule. */
  const refined = (s: DslCall, a: Args) => {
    const n = name(a.need("a name"), a);
    const base = name(a.need("`Text`, `Int` or `Decimal`"), a);
    const mv = a.opt("matching");
    const [min, max, minLength, maxLength, count] = ["min", "max", "minLength", "maxLength", "count"].map((k) => ((v) => (v ? num(v, a) : undefined))(a.opt(k)));
    const alphabet = ((v) => (v ? str(v, a, "an alphabet") : undefined))(a.opt("alphabet"));
    const chars = ((v) => (v ? str(v, a, "the characters") : undefined))(a.opt("chars"));
    let rule: string | undefined;
    // A pattern is read as it is written: `\d` is a digit, and only `\"` stands for a quote.
    if (mv) rule = mv.kind === "string" ? `matching /${mv.raw ? mv.value : mv.source.slice(1, -1).replace(/\\"/g, '"')}/` : a.fail(mv, "`matching =` takes a pattern between quotes");
    else if (count !== undefined) rule = `of ${count} ${chars !== undefined ? `from ${q(chars)}` : (alphabet ?? "digits")}`;
    else if (minLength !== undefined && maxLength !== undefined) rule = `of length ${minLength} to ${maxLength}`;
    else if (maxLength !== undefined) rule = `of length at most ${maxLength}`;
    else if (minLength !== undefined) rule = `of length at least ${minLength}`;
    else if (min !== undefined || max !== undefined) rule = [min !== undefined ? `from ${min}` : "", max !== undefined ? `to ${max}` : ""].filter(Boolean).join(" ");
    else a.fail(s, "a refined type needs its rule");
    if (n !== undefined && base !== undefined && rule !== undefined && a.done()) emit(s, 0, `type ${n} = ${base} ${rule}`);
  };

  // ---------------------------------------------------------------- the file

  const roots = file.statements.filter(ok);
  for (const [i, root] of roots.entries()) {
    if (i > 0) {
      err(root, `one \`${root.name}\` per file: everything of the spec stands in the block of \`${roots[0].name}\``);
      continue;
    }
    rootKind = root.name;
    implemented = kids(root).find((c) => c.name === "implements")?.arguments[0]?.value.source;
    const a = new Args(root);
    const n = name(a.need("its name"), a);
    // A contract of a component may have type parameters, as the component has: `contract(std.pager, of = T)`.
    const ov = root.name === "contract" ? a.opt("of") : undefined;
    const of = !ov ? undefined : ov.kind === "call" && ov.name === "listOf" ? ov.arguments.map((x) => name(x.value, a)).join(", ") : name(ov, a);
    // A contract of its own is of one kind: the ports of a component, or the ports of a service. Its first port says which.
    const COMPONENT_PORTS = ["param", "provides", "operation", "screen"];
    const SERVICE_PORTS = ["endpoint", "everyEndpoint", "profile", "examplesStartAt"];
    const firstPort = root.name === "contract" ? kids(root).find((c) => COMPONENT_PORTS.includes(c.name) || c.name === "endpoint" || c.name === "everyEndpoint") : undefined;
    const ofComponent = !!firstPort && COMPONENT_PORTS.includes(firstPort.name);
    if (n !== undefined && a.done()) emit(root, 0, `${root.name} ${n}${of !== undefined && ofComponent ? ` of ${of}` : ""}`);
    let header = true;
    // A contract of its own says its language (in a component the `contract` block takes it from its file).
    if (root.name === "contract" && !kids(root).some((c) => c.name === "language")) err(root, "`contract` requires `language` in its block");
    if (of !== undefined && !ofComponent) err(root, "`of =` gives the type parameters of a component's contract (`param`, `provides`, `operation`, `screen`): the contract of a service has none");
    for (const c of kids(root)) {
      if (root.name === "contract" && firstPort && (ofComponent ? SERVICE_PORTS : COMPONENT_PORTS).includes(c.name)) {
        err(c, ofComponent
          ? `a contract is of one kind: this one holds the ports of a component (\`${firstPort.name}\`, line ${firstPort.range.start.line}), so \`${c.name}\`, which belongs to the contract of a service, does not stand in it: write the service's contract in a file of its own`
          : `a contract is of one kind: this one holds the ports of a service (\`${firstPort.name}\`, line ${firstPort.range.start.line}), so \`${c.name}\`, which belongs to the contract of a component, does not stand in it: write the component's contract in a file of its own (\`contract(area.name) { param(…) provides(…) operation(…) screen { … } }\`)`);
        continue;
      }
      if (ofComponent && contractPort(c, 0)) {
        header = false;
        continue;
      }
      if (c.name === "purpose") {
        const ca = new Args(c);
        const text = str(ca.need("what it is for, in a sentence"), ca);
        if (!header) err(c, "`purpose` comes first in the block");
        else if (text !== undefined && ca.done()) emit(c, 1, q(text));
        continue;
      }
      header = false;
      // A module's contract is what its reader meets first: after the header lines (and, in a layer, the records its ports need).
      if (c.name === "contract" && (root.name === "app" || root.name === "layer")) {
        const before = root.name === "app" ? ["purpose", "language", "profile", "import", "implements"] : ["purpose", "language", "import", "record", "choice", "refined", "union"];
        const early = kids(root).slice(0, kids(root).indexOf(c)).find((x) => !before.includes(x.name));
        if (early) err(c, root.name === "app"
          ? `the \`contract\` block is the app's first block, after \`purpose\`, \`language\`, \`profile\` and the imports: it stands above \`${early.name}\``
          : `the \`contract\` block of a layer stands after \`purpose\`, \`language\`, the imports and the records its ports need: it stands above \`${early.name}\``);
      }
      top(c);
    }
  }

  // A comment at the end of a statement's line is its note, as `# …` is in the compiler's lines.
  for (const c of file.comments) {
    const i = c.range.start.line - 1;
    if (!c.block && out[i] !== undefined && c.text) out[i] += `  # ${c.text}`;
    // What `intent expand` printed says so on a line of its own: only there do a component's own names stand.
    else if (!c.block && out[i] === undefined && /^expanded by intent expand\b/.test(c.text)) out[i] = `# ${c.text}`;
  }
  const lines = src.split(/\r?\n/).length;
  let text = "";
  for (let i = 0; i < lines; i++) text += (out[i] ?? "") + (i < lines - 1 ? "\n" : "");
  return { text, diagnostics, fatal: false, columns };
}
