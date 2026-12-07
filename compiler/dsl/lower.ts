// A spec is written in dsl-lang (`*.intent.dsl`): every statement is `keyword(arguments) { block }`, and
// `.dsl/intent.json` (schema.ts) says which keyword stands where. This module reads a spec and lowers it to
// the compiler's own lines, which parse.ts turns into the app: one statement for one line, so every
// diagnostic, source map and trace keeps the line of the spec. Those lines are never shown.
import type { Diagnostic } from "../ast.ts";
import { checkSchema, parseDsl, type DslArgument, type DslCall, type DslValue } from "./syntax.ts";
import { FAULTS, NAMED, ROOTS, SCHEMA, STATES, USAGE } from "./schema.ts";

/** The versions of the language (`language(2)`), and the version line each has in the compiler's own lines. */
export const CORE_LANGUAGE: Record<string, string> = { "2": "1.1" };

/** Is this text a spec? Its first statement is a root keyword with its name in parentheses: `app("Counter") {`. */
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
/** What a declared name may be: `add`, `Ticket`, `std.list`. */
const NAME = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)*$/;

export function lower(src: string): { text: string; diagnostics: Diagnostic[]; fatal: boolean; columns: Map<number, number> } {
  const file = parseDsl(src);
  const diagnostics: Diagnostic[] = [];
  const err = (v: { range: { start: { line: number; column: number } } } | undefined, message: string, code = "SYNTAX") =>
    diagnostics.push({ level: "error", code, line: v?.range.start.line ?? 1, col: v?.range.start.column ?? 1, message });
  // The parser may say one thing twice of one place: say it once.
  for (const p of file.problems.filter((p, i, all) => all.findIndex((o) => o.range.start.line === p.range.start.line && o.message === p.message) === i)) err(p, p.message);
  /** The column each line's statement starts at: where a diagnostic on that line points. */
  const columns = new Map<number, number>();
  if (file.problems.length) return { text: "", diagnostics, fatal: true, columns };
  // The statements the schema does not allow are not lowered: one mistake, one error.
  const refused = new Set<number>();
  for (const p of checkSchema(file, SCHEMA)) {
    const message = p.message.replace(/'([^']*)'/g, "`$1`").replace(NAMED.join(" or "), "element");
    // A reference that points at nothing, or at more than one statement, and a name that is given twice: the
    // statement is still read, so that what follows from it is not reported as well.
    if (p.code === "duplicate-name") err(p, `${message}: a name is of one ${/ a (\w+)$/.exec(message)?.[1] ?? "statement"} in a file`, "DUPLICATE");
    else if (p.code === "unresolved-reference" || p.code === "ambiguous-reference")
      err(p, p.code === "unresolved-reference" && /^Unknown (element|field|select|checkbox) /.test(message) ? `${message.replace(/\. Declared: .*$/, "")}: this file declares no such ${/^Unknown (\w+)/.exec(message)![1]}. One of a component, or of the app this one extends, is named in \`part =\`, as in \`click(pager, part = "next")\`` : message.replace(/\. Give each a name of its own, or write which one it is: .*$/, ": give each a name of its own"), "UNKNOWN_NAME");
    else {
      const call = p.statement && file.text.slice(p.statement.start.offset).match(/^[A-Za-z_]\w*/)?.[0];
      err(p, call && Object.hasOwn(USAGE, call) ? `${message.replace(/: write "([^"]*)"$/, ": write `\"$1\"`")}: expected \`${USAGE[call]}\`` : message);
      if (p.code !== "missing-keyword" && p.code !== "repeated-keyword") refused.add((p.statement ?? p.range).start.offset);
    }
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
  const dotted = (v: DslValue): string | undefined => {
    if (v.kind === "name") return v.index === null ? v.name : `${v.name}[${v.index}]`;
    if (v.kind !== "qualified") return undefined;
    const [left, right] = [dotted(v.receiver), dotted(v.selector)];
    return left === undefined || right === undefined ? undefined : `${left}.${right}`;
  };
  /** A name the statement refers to, plain or with dots (`pager.next`, `std.list`, `audit[1].caller`); a part that is not a name stands between backticks. */
  const name = (v: DslValue | undefined, a: Args, what = "a name"): string | undefined => {
    if (!v) return undefined;
    const n = dotted(v);
    if (n !== undefined) return n;
    if (v.kind === "string" && NAME.test(v.value)) return a.fail(v, `\`${v.source}\` refers to something, so it stands without quotes: \`${v.value}\``);
    return a.fail(v, `\`${v.source}\` is not ${what}`);
  };
  /** The name a statement gives what it declares: a string, `"add"` or `"std.list"`. */
  const declared = (v: DslValue | undefined, a: Args, what = "a name"): string | undefined => {
    if (!v) return undefined;
    if (v.kind === "string" && NAME.test(v.value)) return v.value;
    const n = v.kind === "string" ? undefined : dotted(v);
    if (n !== undefined) return a.fail(v, `the name a statement declares stands between quotes: \`"${n}"\``);
    return a.fail(v, `\`${v.source}\` is not ${what} (letters and digits between quotes, as in \`"add"\`)`);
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

  /**
   * The element a step or a handler is about. One this file declares is referred to by its name: `click(add)`.
   * One that is declared elsewhere is named by a text in `part =`: an element of a component behind a `use`
   * (`click(pager, part = "next")`), or one of the app this one extends (`click(part = "export")`).
   */
  const target = (v: DslValue | undefined, a: Args, what: string, needed = true): string | undefined => {
    const pv = a.opt("part");
    const part = pv ? str(pv, a, "the name of an element") : undefined;
    if (pv && part !== undefined && !/^[A-Za-z_][A-Za-z0-9_]*(\[\d+\])?(\.[A-Za-z_][A-Za-z0-9_]*(\[\d+\])?)*$/.test(part)) return a.fail(pv, `\`${pv.source}\` is not the name of an element`);
    if (!v && !pv) return needed ? a.fail(a.call, `\`${a.call.name}\` needs ${what}`) : undefined;
    const el = v ? name(v, a, "an element") : undefined;
    if ((v && el === undefined) || (pv && part === undefined)) return undefined;
    if (el !== undefined && el.includes(".")) return a.fail(v, `an element of a component is named in \`part =\`: \`${el.slice(0, el.indexOf("."))}, part = "${el.slice(el.indexOf(".") + 1)}"\``);
    return [el, part].filter((x) => x !== undefined).join(".");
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
  /** `has("name", Type, default)`, with `key`, `stored` or `param` before it in the compiler's lines. */
  const field = (s: DslCall, indent: number, prefix = "", needsDefault = false) => {
    const a = new Args(s);
    const n = declared(a.need("a name"), a);
    const t = type(a.need("a type"), a);
    const d = s.block ? "table" : lit(a.next(), a);
    if (needsDefault && d === undefined && !a.bad) return void err(s, `a value of the state needs a default: \`${s.name}(${n}, ${s.arguments[1]?.value.source}, …)\``);
    if (n !== undefined && t !== undefined && a.done()) emit(s, indent, `${prefix}${n}: ${t}${d !== undefined ? ` = ${d}` : ""}`);
    if (s.block) table(s, indent + 1);
  };
  /** `path("id", Int)`, `provides("caller", Text)`, `event("created", Ticket)`: a name and its type. */
  const typed = (s: DslCall, indent: number, prefix: string) => {
    const a = new Args(s);
    const n = declared(a.need("a name"), a);
    const t = type(a.need("a type"), a);
    if (n !== undefined && t !== undefined && a.done()) emit(s, indent, `${prefix}${n}: ${t}`);
  };
  const param = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const n = declared(a.need("a name"), a);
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
        const x = declared(a.need("the name of one item"), a);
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
        const into = target(a.opt("into"), a, "`into =`, the field");
        return out_(text !== undefined && into !== undefined ? `type ${q(text)} into ${into}${rows(a)}` : undefined);
      }
      case "click": case "toggle": {
        const el = target(a.next(), a, "an element");
        return out_(el !== undefined ? `${s.name} ${el}${rows(a)}` : undefined);
      }
      case "choose": {
        const v = a.need("the value to choose");
        const value = v?.kind === "string" ? q(v.value) : name(v, a, "a value");
        const el = target(a.opt("in"), a, "`in =`, the select");
        return out_(value !== undefined && el !== undefined ? `choose ${value} in ${el}${rows(a)}` : undefined);
      }
      case "press": {
        const key = name(a.need("a key"), a);
        return out_(key !== undefined ? `press ${key}${opt(target(a.opt("in"), a, "", false), (x) => ` in ${x}`)}` : undefined);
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
          } else a.fail(o, `\`${o.source}\` is not \`header(name, value)\`, \`query("name", value)\` or \`body("name", value)\``);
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
      const n = declared(a.need("a name"), a);
      const doc = a.next();
      const d = doc ? str(doc, a) : undefined;
      if (n !== undefined && a.done()) emit(s, indent, `${prefix}slot ${n}${d !== undefined ? ` ${q(d)}` : ""}`);
      for (const c of kids(s)) element(c, indent + 1);
      return;
    }
    if (s.name === "use") {
      const n = declared(a.need("a name"), a);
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
      const n = declared(a.need("a name"), a);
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
        const n = nv ? declared(nv, a) : undefined;
        const path = nv ? str(a.need("a path"), a) : undefined;
        if (a.done() && (!nv || (n !== undefined && path !== undefined))) emit(s, indent, nv ? `screen ${n} ${q(path!)}` : "screen");
        for (const c of kids(s)) c.name === "path" ? typed(c, indent + 1, "path ") : element(c, indent + 1);
        return true;
      }
      case "on": {
        const verb = name(a.need("what happens (`click`, `type`, `tick`, …)"), a);
        // What it is about: an element (`on(click, add)`), or with `of =` an answer, an event or a screen.
        const ov = a.opt("of");
        const about = ov ? name(ov, a) : target(a.next(), a, "", false);
        if (verb !== undefined && a.done()) emit(s, indent, `${prefix}on ${verb}${about !== undefined ? ` ${about}` : ""}`);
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
  /** `let("name", "sentence")`, or with its type: `let("total", Decimal, "the sum of …")`. */
  const derived = (s: DslCall, indent: number) => {
    const a = new Args(s);
    const n = declared(a.need("a name"), a);
    const all = a.rest();
    const t = all.length && all[0].kind !== "string" ? type(all.shift(), a) : undefined;
    const text = sentence(all, a) ?? a.fail(s, "`let` needs its sentence");
    if (n !== undefined && text !== undefined && a.done()) emit(s, indent, `${n}${t !== undefined ? `: ${t}` : ""} = ${text}`);
  };
  const component = (s: DslCall, indent: number, prefix = "") => {
    const a = new Args(s);
    const n = declared(a.need("a name"), a);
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
      } else if (c.name === "param") param(c, indent + 1);
      else if (c.name === "examplesWith") {
        // What the component's examples run with: sample records and choices, the host's state, the params and the slots.
        if (new Args(c).done()) emit(c, indent + 1, "examples with");
        for (const x of kids(c)) {
          if (x.name === "set") binding(x, indent + 2);
          else if (x.name === "has" || x.name === "stored") field(x, indent + 2, x.name === "stored" ? "stored " : "");
          else if (x.name === "fill") fill(x, indent + 2);
          else top(x, indent + 2);
        }
      } else block(c, indent + 1);
    }
  };

  // ---------------------------------------------------------------- the top of a spec

  const top = (s: DslCall, d = 0) => {
    if (block(s, d)) return;
    const a = new Args(s);
    const say = (text: string | undefined) => {
      if (text !== undefined && a.done()) emit(s, d, text);
    };
    switch (s.name) {
      case "language": {
        const v = a.need("the version");
        const core = v && Object.hasOwn(CORE_LANGUAGE, v.source) ? CORE_LANGUAGE[v.source] : undefined;
        if (v && core === undefined) return void a.fail(v, `a spec in this form is \`language(2)\`, not \`language(${v.source})\``);
        return say(core !== undefined ? `language ${core}` : undefined);
      }
      case "profile": case "extends": case "implements": {
        const first = s.arguments[0]?.value;
        // A file where a contract's name belongs: say where a contract lives.
        if (s.name === "implements" && first?.kind === "string") {
          a.fail(s, "`implements` takes a contract's name, not a file: `implements(area.name)`. A contract lives in `lib/<area>/<name>.intent.dsl` and starts with `contract(\"area.name\")`");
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
          if (c.name === "testedWith") {
            const p = str(ca.need("the provider's spec"), ca);
            if (p !== undefined && ca.done()) emit(c, 1, `tested with ${q(p)}`);
          } else {
            const l = name(ca.need("a layer"), ca);
            if (l !== undefined && ca.done()) emit(c, 1, `through ${l}`);
            for (const b of kids(c)) binding(b, 2);
          }
        }
        return;
      }
      case "behind": {
        const alias = declared(a.need("a name"), a);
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
      case "event": return typed(s, 0, "event ");
      case "endpoint": {
        const n = declared(a.need("a name"), a);
        const mv = a.next();
        const method = mv ? name(mv, a, "a method") : undefined;
        const path = mv ? str(a.need("a path"), a) : undefined;
        say(n !== undefined && (!mv || (method !== undefined && path !== undefined)) ? `endpoint ${n}${mv ? ` ${method} ${q(path!)}` : ""}` : undefined);
        for (const c of kids(s)) endpointLine(c);
        return;
      }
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
        const n = declared(a.need("a name"), a);
        say(n !== undefined ? `record ${n}` : undefined);
        for (const c of kids(s)) field(c, d + 1, c.name === "key" ? "key " : "");
        return;
      }
      case "choice": case "union": {
        const n = declared(a.need("a name"), a);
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
        for (const c of kids(s)) binding(c, 1);
        return;
      case "function": {
        const n = declared(a.need("a name"), a);
        const returns = type(a.need("the type it gives"), a);
        const params = a.others().map((p) => ({ name: p.name, type: type(p.value, a) }));
        return say(n !== undefined && returns !== undefined && params.every((p) => p.type !== undefined) ? `function ${n}(${params.map((p) => `${p.name}: ${p.type}`).join(", ")}): ${returns}` : undefined);
      }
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
  const answers = (s: DslCall, indent: number, prefix = "") => {
    const a = new Args(s);
    const status = num(a.need("a status"), a, "a status");
    const tv = a.next();
    const t = tv ? type(tv, a) : undefined;
    if (status !== undefined && a.done()) emit(s, indent, `${prefix}answers ${status}${t !== undefined ? ` ${t}` : ""}`);
  };
  const endpointLine = (s: DslCall) => {
    const a = new Args(s);
    switch (s.name) {
      case "path": case "query": case "body": return typed(s, 1, `${s.name} `);
      case "answers": return answers(s, 1);
      case "returns": {
        const t = type(a.need("a type"), a);
        if (t !== undefined && a.done()) emit(s, 1, `returns ${t}`);
        return;
      }
      case "effect": {
        const kind = name(a.need("`external`"), a);
        const ov = a.opt("of");
        const of = ov ? name(ov, a) : undefined;
        if (kind !== undefined && a.done()) emit(s, 1, `effect ${kind}${of !== undefined ? ` of @${of}` : ""}`);
        return;
      }
      case "undoneBy": {
        const ep = name(a.need("an endpoint"), a);
        const args = a.others().map((p) => ({ name: p.name, value: str(p.value, a, "a reference (`\"@charge.body.id\"`)") }));
        if (ep !== undefined && a.done() && args.every((x) => x.value !== undefined)) emit(s, 1, `undone by ${ep}${args.length ? ` with ${args.map((x) => `${x.name} = ${x.value}`).join(", ")}` : ""}`);
        return;
      }
      default: return body(s, 1);
    }
  };
  /** `refined("Email", Text, matching = "…")`: a base type with a rule. */
  const refined = (s: DslCall, a: Args) => {
    const n = declared(a.need("a name"), a);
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
    const a = new Args(root);
    const n = declared(a.need("its name"), a);
    if (n !== undefined && a.done()) emit(root, 0, `${root.name} ${n}`);
    let header = true;
    for (const c of kids(root)) {
      if (c.name === "purpose") {
        const ca = new Args(c);
        const text = str(ca.need("what it is for, in a sentence"), ca);
        if (!header) err(c, "`purpose` comes first in the block");
        else if (text !== undefined && ca.done()) emit(c, 1, q(text));
        continue;
      }
      header = false;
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
