// The printer's last step: the compiler's own lines (print.ts) written as a spec, statement for statement.
// It is the opposite of lower.ts; a line it cannot write is an error that names the line, never a guess.
// It is right when what it writes lowers to the same app: tests/dsl.test.ts holds every spec of this
// repository to that.
import { fromBraces, splitComment } from "../braces.ts";
import { COLOR_ROLES, PRESENTATIONS } from "../parse.ts";
import { parseString } from "../words.ts";
import { FAULTS, STATES } from "./schema.ts";
import { LANGUAGE, q, sentenceToCore } from "./lower.ts";

interface Line {
  text: string;
  line: number;
  note?: string;
  /** The comment lines above it, and whether an empty line stands above those. */
  above: string[];
  gap: boolean;
  children: Line[];
}

const LOWER = "[a-z][A-Za-z0-9]*";
const UPPER = "[A-Z][A-Za-z0-9]*";
const STR = '"(?:[^"\\\\]|\\\\.)*"';
const QN = `${LOWER}(?:\\.${LOWER}|\\[\\d+\\])*`;
const DECL = `${LOWER}(?:\\.${LOWER})*`;
const BUNDLE = `${LOWER}(?:\\.${LOWER})*`;
const HEADER = "[a-z0-9][a-z0-9-]*";
const re = (s: string) => new RegExp(`^${s}$`);

export class CannotPrint extends Error {
  line: number;
  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

/** A text as dsl-lang writes it. */
const dq = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/\$\{/g, "\\${")}"`;
const text = (core: string) => dq(parseString(core)!);

/** A sentence as a string: its texts between single quotes where that reads back the same, else as they are. */
export function sentenceToDsl(s: string, line = 0): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '"') {
      out += s[i];
      continue;
    }
    let j = i + 1;
    while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1;
    const seg = s.slice(i, j + 1);
    const v = parseString(seg);
    const plain = v !== undefined && !/['"\\\n\t]/.test(v) && q(v) === seg && (i === 0 || /[\s(\[{,:=]/.test(s[i - 1])) && !/[A-Za-z0-9]/.test(s[j + 1] ?? "");
    out += plain ? `'${v}'` : seg;
    i = j;
  }
  if (sentenceToCore(out) === s) return dq(out);
  if (sentenceToCore(s) === s) return dq(s);
  throw new CannotPrint(line, `this sentence has a \`'\` that would read as the start of a text: ${s}`);
}

/** A name, with the parts that are not plain names between backticks: `audit[1].caller`, `header.x-api-key`. */
const path = (n: string) =>
  n
    .split(".")
    .map((p) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(p) && !["true", "false", "null"].includes(p) ? p : `\`${p}\``))
    .join(".");

function splitTop(s: string, sep = ","): string[] {
  const out: string[] = [];
  let depth = 0;
  let inStr = false;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr && ch === "\\") {
      cur += ch + (s[++i] ?? "");
      continue;
    }
    if (ch === '"') inStr = !inStr;
    else if (!inStr && (ch === "[" || ch === "{")) depth++;
    else if (!inStr && (ch === "]" || ch === "}")) depth--;
    if (ch === sep && !inStr && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  if (cur.trim() || sep === "|") out.push(cur.trim());
  return out;
}

export function raise(source: string): string {
  const braces = fromBraces(source);
  if (braces.errors.length) throw new CannotPrint(braces.errors[0].line, braces.errors[0].message);

  // The lines as a tree, by their indentation, with the comments that stand above each.
  const roots: Line[] = [];
  const stack: { node: Line; indent: number }[] = [];
  let above: string[] = [];
  let gap = false;
  const sourceLines = source.split(/\r?\n/);
  braces.text.split(/\r?\n/).forEach((raw, idx) => {
    const [code, comment] = splitComment(raw);
    const note = comment.replace(/^#\s?/, "").trimEnd();
    if (!code.trim()) {
      if (comment) above.push(note);
      else if (!sourceLines[idx]?.trim()) gap = true;
      return;
    }
    const indent = code.length - code.trimStart().length;
    const node: Line = { text: code.trim(), line: idx + 1, note: comment ? note.trim() || undefined : undefined, above, gap, children: [] };
    above = [];
    gap = false;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    (stack.length ? stack[stack.length - 1].node.children : roots).push(node);
    stack.push({ node, indent });
  });
  const trailing = above;

  const out: string[] = [];
  const fail = (n: Line, what: string): never => {
    throw new CannotPrint(n.line, `${what}: \`${n.text}\``);
  };
  const flat = (n: Line): string => n.children.map((c) => " " + c.text + flat(c)).join("");
  const full = (n: Line, t: string) => (t + flat(n)).trim();
  const sent = (n: Line, t: string) => sentenceToDsl(full(n, t), n.line);
  const pad = (depth: number) => "    ".repeat(depth);
  const lead = (n: Line, depth: number, first = false) => {
    if (n.gap && !first && out.length && out[out.length - 1].trim() !== "" && !out[out.length - 1].trimEnd().endsWith("{")) out.push("");
    for (const c of n.above) out.push(pad(depth) + (c ? `// ${c}` : "//"));
  };
  /** One statement on its line. */
  const say = (n: Line, depth: number, stmt: string) => {
    lead(n, depth);
    out.push(pad(depth) + stmt + (n.note ? `  // ${n.note}` : ""));
  };
  /** A statement with a block: `inner` writes what stands in it. */
  const open = (n: Line, depth: number, stmt: string, inner: () => void) => {
    lead(n, depth);
    out.push(`${pad(depth)}${stmt} {${n.note ? `  // ${n.note}` : ""}`);
    inner();
    out.push(pad(depth) + "}");
  };

  // ---------------------------------------------------------------- values

  const type = (s: string, n: Line): string => {
    s = s.trim();
    let m: RegExpMatchArray | null;
    if ((m = s.match(/^List\s+(.+)$/))) return `List(${type(m[1], n)})`;
    if ((m = s.match(/^Map\s+(.+)$/))) return `Map(${type(m[1], n)})`;
    if ((m = s.match(/^(.+?)\s+or\s+nothing$/)) || (m = s.match(/^Maybe\s+(.+)$/))) return `Maybe(${type(m[1], n)})`;
    if ((m = s.match(re(`ref\\s+(${UPPER})`)))) return `ref(${m[1]})`;
    if ((m = s.match(re(`ref\\s+(${UPPER})\\s+in\\s+(${LOWER})`)))) return `ref(${m[1]}, in = ${m[2]})`;
    if (re(UPPER).test(s)) return s;
    return fail(n, `\`${s}\` is not a type`);
  };
  const number = (s: string) => (s.startsWith("-") ? `minus(${s.slice(1)})` : s);
  /** A literal, a list `[a, b]` or a record `{ name = value }`. */
  const lit = (s: string, n: Line): string => {
    s = s.trim();
    if (re(STR).test(s)) return text(s);
    if (/^-?\d+(\.\d+)?$/.test(s)) return number(s);
    if (s === "true" || s === "false" || s === "nothing") return s;
    if (s === "[]") return "listOf()";
    if (/^\{\s*\}$/.test(s)) return "recordOf()";
    if (/^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}Z)?)?$/.test(s)) return `date(${dq(s)})`;
    if (re(UPPER).test(s)) return s;
    if (s.startsWith("[") && s.endsWith("]")) return `listOf(${splitTop(s.slice(1, -1)).map((x) => lit(x, n)).join(", ")})`;
    if (s.startsWith("{") && s.endsWith("}")) {
      const fields = splitTop(s.slice(1, -1)).map((part) => {
        const m = part.match(new RegExp(`^(${LOWER}|${STR})\\s*=\\s*(.+)$`));
        if (!m) return fail(n, `\`${part}\` is not \`field = value\``);
        const key = m[1].startsWith('"') ? parseString(m[1])! : m[1];
        return `${path(key).includes(".") ? `\`${key}\`` : path(key)} = ${lit(m[2], n)}`;
      });
      return `recordOf(${fields.join(", ")})`;
    }
    return fail(n, `\`${s}\` is not a value`);
  };
  /** The rows under `= table`. */
  const table = (n: Line, depth: number) => {
    const [head, ...rows] = n.children;
    if (!head) return;
    say(head, depth, `columns(${splitTop(head.text, "|").join(", ")})`);
    for (const r of rows) say(r, depth, `row(${splitTop(r.text, "|").map((c) => lit(c, r)).join(", ")})`);
  };
  /** `name = value, value` or `name = table`: a param's value. */
  const binding = (n: Line, depth: number) => {
    const m = n.text.match(new RegExp(`^(${LOWER})\\s*=\\s*(.+)$`));
    if (!m) return fail(n, "not a binding");
    if (m[2].trim() === "table") return open(n, depth, `set(${m[1]})`, () => table(n, depth + 1));
    const v = full(n, m[2]);
    const values = re(DECL).test(v) && !["true", "false", "nothing"].includes(v) ? [path(v)] : splitTop(v).map((x) => lit(x, n));
    say(n, depth, `set(${m[1]}, ${values.join(", ")})`);
  };
  /** `name: Type = default`, as `has`, `key`, `stored`. */
  const field = (n: Line, depth: number, kw: string, t = n.text) => {
    const m = t.match(new RegExp(`^(${DECL})\\s*:\\s*([^=]+?)\\s*(?:=\\s*(.+))?$`));
    if (!m) return fail(n, "not a field");
    const head = `${kw}(${path(m[1])}, ${type(m[2], n)}`;
    if (m[3]?.trim() === "table") return open(n, depth, `${head})`, () => table(n, depth + 1));
    say(n, depth, `${head}${m[3] !== undefined ? `, ${lit(m[3], n)}` : ""})`);
  };
  const param = (n: Line, depth: number, component: boolean) => {
    const m = component
      ? n.text.match(new RegExp(`^param\\s+(${LOWER})(?:\\s*:\\s*([A-Za-z][\\w ]*?))?(?:\\s+(${STR}))?(?:\\s*=\\s*(.+))?$`))
      : ((x) => x && [x[0], x[1], x[2], undefined, x[3]])(n.text.match(new RegExp(`^param\\s+(${LOWER})\\s*:\\s*([^=]+?)\\s*(?:=\\s*(.+))?$`)));
    if (!m) return fail(n, "not a param");
    let def: string | undefined;
    if (m[4] !== undefined) {
      const v = (m[4] as string).trim();
      const parts = splitTop(v);
      def = re(DECL).test(v) && !["true", "false", "nothing"].includes(v) ? path(v) : parts.length > 1 ? `listOf(${parts.map((x) => lit(x, n)).join(", ")})` : lit(v, n);
    }
    say(n, depth, `param(${m[1]}${m[2] ? `, ${type(m[2] as string, n)}` : ""}${def !== undefined ? `, default = ${def}` : ""}${m[3] ? `, doc = ${text(m[3] as string)}` : ""})`);
  };

  // ---------------------------------------------------------------- bodies

  const body = (nodes: Line[], depth: number) => {
    for (const c of nodes) {
      let m: RegExpMatchArray | null;
      if (c.text.startsWith("- ")) say(c, depth, `step(${sent(c, c.text.slice(2))})`);
      else if ((m = c.text.match(/^if\s+(.+)$/))) open(c, depth, `if(${sentenceToDsl(m[1], c.line)})`, () => body(c.children, depth + 1));
      else if ((m = c.text.match(/^else\s+if\s+(.+)$/))) open(c, depth, `elseIf(${sentenceToDsl(m[1], c.line)})`, () => body(c.children, depth + 1));
      else if (c.text === "else") open(c, depth, "else", () => body(c.children, depth + 1));
      else if ((m = c.text.match(/^for\s+each\s+@?([a-z]\w*)\s+in\s+((?:its\s+@|(?:that|this)\s+[a-z]\w*['’]s\s+@|@)?[a-z]\w*(?:\.[a-z]\w*)*(?:['’]s\s+@[a-z]\w*)*)(?:\s+(where|whose)\s+(.+))?$/))) {
        const list = /^@?[a-z]\w*(?:\.[a-z]\w*)*$/.test(m[2]) ? path(m[2].replace(/^@/, "")) : dq(m[2]);
        open(c, depth, `forEach(${m[1]}, in = ${list}${m[3] ? `, ${m[3]} = ${sentenceToDsl(m[4], c.line)}` : ""})`, () => body(c.children, depth + 1));
      } else if ((m = c.text.match(/^answer\s+(.+)$/))) say(c, depth, `answer(${sentenceToDsl(m[1], c.line)})`);
      else if (c.text === "stop") say(c, depth, "stop");
      else fail(c, "not a step");
    }
  };

  // ---------------------------------------------------------------- example steps

  const ONE_ROW = `\\s+on\\s+row\\s+(?:\\d+|with\\s+${STR})(?:\\s+of\\s+${QN})?`;
  const ROW = `((?:${ONE_ROW})*)`;
  const rows = (suffix: string | undefined, n: Line): string => {
    const levels = [...(suffix ?? "").matchAll(new RegExp(`\\s+on\\s+row\\s+(\\d+|with\\s+(${STR}))(?:\\s+of\\s+(${QN}))?`, "g"))];
    if (levels.length > 2) fail(n, "rows more than two levels deep");
    return levels.map((x, i) => `, ${i ? "inRow" : "row"} = ${x[2] !== undefined ? text(x[2]) : x[1]}${x[3] ? `, ${i ? "inOf" : "of"} = ${path(x[3])}` : ""}`).join("");
  };
  const NUMCMP = `(at\\s+least|at\\s+most|above|below)\\s+(-?\\d+(?:\\.\\d+)?|${QN})`;
  const cmp = (op: string, rhs: string) => `${{ "at least": "atLeast", "at most": "atMost", above: "above", below: "below" }[op.replace(/\s+/g, " ")]}(${/^-?\d/.test(rhs) ? number(rhs) : path(rhs)})`;
  const step = (c: Line): string => {
    const t = c.text;
    let m: RegExpMatchArray | null;
    if ((m = t.match(re(`type\\s+(${STR})\\s+into\\s+(${QN})${ROW}`)))) return `type(${text(m[1])}, into = ${path(m[2])}${rows(m[3], c)})`;
    if ((m = t.match(re(`(click|toggle)\\s+(${QN})${ROW}`)))) return `${m[1]}(${path(m[2])}${rows(m[3], c)})`;
    if ((m = t.match(re(`choose\\s+(${UPPER}|${STR})\\s+in\\s+(${QN})${ROW}`)))) return `choose(${m[1].startsWith('"') ? text(m[1]) : m[1]}, in = ${path(m[2])}${rows(m[3], c)})`;
    if ((m = t.match(re(`snapshot\\s+(${STR})`)))) return `snapshot(${text(m[1])})`;
    if ((m = t.match(re(`call\\s+(${LOWER}(?:\\.${LOWER})?)(?:\\s+as\\s+(${STR}))?(?:\\s+with\\s+(.+))?`)))) {
      const args: string[] = [path(m[1])];
      if (m[2] !== undefined) args.push(`as(${text(m[2])})`);
      const params: string[] = [];
      for (const part of m[3] ? splitTop(m[3]) : []) {
        const hm = part.match(re(`header\\s+(${HEADER})\\s*=\\s*(.+)`));
        if (hm) {
          args.push(`header(${path(hm[1])}, ${lit(hm[2], c)})`);
          continue;
        }
        const am = part.match(re(`(${LOWER})\\s*=\\s*(.+)`));
        if (!am) return fail(c, `\`${part}\` is not \`name = value\``);
        params.push(`${path(am[1])} = ${/^\{[a-z][\w.[\]]*\}$/i.test(am[2].trim()) ? path(am[2].trim().slice(1, -1)) : lit(am[2], c)}`);
      }
      return `call(${[...args, ...params].join(", ")})`;
    }
    if ((m = t.match(re(`given\\s+(${LOWER})\\s*=\\s*(.+)`)))) return `given(${m[1]}, ${lit(m[2], c)})`;
    if ((m = t.match(re(`request\\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD)\\s+(${STR})(?:\\s+with\\s+(.+))?`)))) {
      const args = (m[3] ? splitTop(m[3]) : []).map((part) => {
        const am = part.match(re(`(header|query|body)\\s+(${HEADER})\\s*=\\s*(.+)`));
        return am ? `${am[1]}(${path(am[2])}, ${lit(am[3], c)})` : fail(c, `\`${part}\` is not \`header|query|body name = value\``);
      });
      return `request(${[m[1], text(m[2]), ...args].join(", ")})`;
    }
    if ((m = t.match(re(`see\\s+(${QN})\\s+is\\s+absent`)))) return `see(${path(m[1])}, absent)`;
    if ((m = t.match(re(`see\\s+((?:${LOWER}\\.)?header[.\\s](${HEADER}))\\s*(?:=\\s*(${STR})|is\\s+absent)`)))) return `see(${path(m[1].replace(/header\s+/, "header."))}, ${m[3] !== undefined ? text(m[3]) : "absent"})`;
    if (t === "restart") return "restart";
    if (t === "go back") return "goBack";
    if ((m = t.match(re(`press\\s+Escape(?:\\s+in\\s+(${QN}))?`)))) return `press(Escape${m[1] ? `, in = ${path(m[1])}` : ""})`;
    if ((m = t.match(re(`see\\s+screen\\s*=\\s*(${LOWER})`)))) return `see(screen, ${path(m[1])})`;
    if ((m = t.match(re(`open\\s+(${STR})`)))) return `open(${text(m[1])})`;
    if ((m = t.match(/^steer\s+random\s+shuffle\s+(keeps|reverses)\s+order$/))) return `steerRandom(shuffle, ${m[1]})`;
    if ((m = t.match(/^steer\s+random\s+pick\s+(\d+)$/))) return `steerRandom(pick, ${m[1]})`;
    if ((m = t.match(re(`steer\\s+random\\s+(${UPPER})\\s*=\\s*(.+)`)))) return `steerRandom(${m[1]}, ${splitTop(m[2]).map((x) => lit(x, c)).join(", ")})`;
    if ((m = t.match(/^steer\s+([a-z]\w*)\s+(lose\s+request|lose\s+answer|duplicate|slow|restart\s+after\s+effect|expire\s+keys|fail)(?:\s+(\d+))?$/))) {
      const fault = Object.keys(FAULTS).find((k) => FAULTS[k] === m![2].replace(/\s+/g, " "))!;
      return `steer(${m[1]}, ${fault}${m[3] ? `, ${m[3]}` : ""})`;
    }
    if ((m = t.match(/^tick(?:\s+(\d+)\s+times?)?$/))) return m[1] ? `tick(${m[1]})` : "tick";
    if ((m = t.match(/^size\s+([A-Za-z][a-zA-Z0-9]*)$/))) return `size(${m[1]})`;
    if ((m = t.match(/^wait\s+(\d+(?:ms|s|m|h|d))$/))) return `wait(${m[1]})`;
    if ((m = t.match(re(`see\\s+(${QN})${ROW}\\s+has\\s+(at\\s+most\\s+|at\\s+least\\s+)?(\\d+|${LOWER})\\s+rows?`)))) {
      const n = m[3] ? `${m[3].includes("most") ? "atMost" : "atLeast"}(${m[4]})` : m[4];
      return `see(${path(m[1])}, rows = ${n}${rows(m[2], c)})`;
    }
    if ((m = t.match(re(`see\\s+every\\s+row\\s+of\\s+(${QN})\\s*:\\s*(.+)`)))) {
      const every = `, every = ${path(m[1])})`;
      const inner = m[2].trim();
      let im: RegExpMatchArray | null;
      if ((im = inner.match(re(`(${QN})\\s+is\\s+${NUMCMP}`)))) return `see(${path(im[1])}, ${cmp(im[2], im[3])}${every}`;
      if ((im = inner.match(re(`(${QN})\\s+is\\s+(${STATES.join("|")})`)))) return `see(${path(im[1])}, ${im[2]}${every}`;
      if ((im = inner.match(re(`(${QN})\\s+has\\s+(?:tone\\s+([a-z]+)|no\\s+tone)`)))) return `see(${path(im[1])}, tone = ${im[2] ?? "none"}${every}`;
      if ((im = inner.match(re(`(${QN})\\s*=\\s*(${STR})`)))) return `see(${path(im[1])}, ${text(im[2])}${every}`;
      return fail(c, "not a check of every row");
    }
    if ((m = t.match(re(`see\\s+(${QN})${ROW}\\s+is\\s+${NUMCMP}`)))) return `see(${path(m[1])}, ${cmp(m[3], m[4])}${rows(m[2], c)})`;
    if ((m = t.match(re(`see\\s+(${QN})${ROW}\\s+has\\s+(?:tone\\s+([a-z]+)|no\\s+tone)`)))) return `see(${path(m[1])}, tone = ${m[3] ?? "none"}${rows(m[2], c)})`;
    if ((m = t.match(re(`see\\s+(${QN})${ROW}\\s+is\\s+(${STATES.join("|")})`)))) return `see(${path(m[1])}, ${m[3]}${rows(m[2], c)})`;
    if ((m = t.match(re(`see\\s+(${QN})${ROW}\\s*=\\s*(.+)`)))) return `see(${path(m[1])}, ${lit(m[3], c)}${rows(m[2], c)})`;
    return fail(c, "not an example step");
  };

  // ---------------------------------------------------------------- elements

  const KINDS = Object.keys(PRESENTATIONS);
  const element = (c: Line, depth: number) => {
    const t = c.text;
    let m: RegExpMatchArray | null;
    if ((m = t.match(re(`slot\\s+(${LOWER})(?:\\s+(${STR}))?`)))) {
      const head = `slot(${m[1]}${m[2] ? `, ${text(m[2])}` : ""})`;
      return c.children.length ? open(c, depth, head, () => c.children.forEach((k) => element(k, depth + 1))) : say(c, depth, head);
    }
    const kw = t.split(/\s+/)[0];
    if (!KINDS.includes(kw)) return fail(c, "not an element");
    if (kw === "use") {
      const um = t.match(re(`use\\s+(${LOWER})\\s*=\\s*(${UPPER})`)) ?? fail(c, "not a `use`");
      const head = `use(${um[1]}, ${um[2]})`;
      if (!c.children.length) return say(c, depth, head);
      return open(c, depth, head, () => {
        for (const k of c.children) {
          let vm: RegExpMatchArray | null;
          if ((vm = k.text.match(/^visible\s+when\s+(.+)$/))) say(k, depth + 1, `visibleWhen(${sent(k, vm[1])})`);
          else if ((vm = k.text.match(re(`look\\s+(${STR})`)))) say(k, depth + 1, `look(${text(vm[1])})`);
          else if (re(LOWER).test(k.text) && k.children.length) open(k, depth + 1, `fill(${k.text})`, () => k.children.forEach((x) => element(x, depth + 2)));
          else binding(k, depth + 1);
        }
      });
    }
    let rest = t.slice(kw.length).trim();
    let as: string | undefined;
    const asMatch = rest.match(/\s+as\s+([A-Za-z][A-Za-z0-9]*)$/);
    if (asMatch && (PRESENTATIONS[kw as keyof typeof PRESENTATIONS].includes(asMatch[1]) || /^[A-Z]/.test(asMatch[1]))) {
      as = asMatch[1];
      rest = rest.slice(0, asMatch.index).trim();
    }
    // `as badge` on a line of its own (after a long `= …`) is the same word.
    const kids = c.children.filter((k) => {
      const am = k.text.match(/^as\s+([A-Za-z][A-Za-z0-9]*)$/);
      if (am) as = am[1];
      return !am;
    });
    const args: string[] = [];
    if (kw === "heading") args.push(re(STR).test(rest) ? text(rest) : fail(c, "not a heading"));
    else if (kw === "list") {
      m = rest.match(re(`(${DECL})\\s+of\\s+(${UPPER})(?:\\s*=\\s*(.+))?`)) ?? fail(c, "not a list");
      args.push(path(m[1]), `of = ${m[2]}`);
      if (m[3] !== undefined) args.push(`is = ${sentenceToDsl(m[3], c.line)}`);
    } else if (kw === "select" && (m = rest.match(re(`(${DECL})(?:\\s+(${STR}))?\\s+from\\s+(${LOWER})\\.(${LOWER})`)))) {
      args.push(path(m[1]));
      if (m[2] !== undefined) args.push(text(m[2]));
      args.push(`from = ${m[3]}.${m[4]}`);
    } else {
      m = rest.match(re(`(${DECL})(?:\\s+(${STR}))?(?:\\s*=\\s*(.+))?`)) ?? fail(c, "not an element");
      args.push(path(m[1]));
      if (m[2] !== undefined) args.push(text(m[2]));
      if (m[3] !== undefined) {
        const expr = m[3].trim();
        // A text shows a template as it is; anything else it shows is a sentence.
        if (kw === "text" && re(STR).test(expr) && q(parseString(expr)!) === expr) args.push(text(expr));
        else args.push(`is = ${sentenceToDsl(expr, c.line)}`);
      }
    }
    if (as !== undefined) args.push(`as = ${as}`);
    const head = `${kw}(${args.join(", ")})`;
    if (!kids.length) return say(c, depth, head);
    open(c, depth, head, () => {
      for (const k of kids) {
        let mm: RegExpMatchArray | null;
        if ((mm = k.text.match(/^visible\s+when\s+(.+)$/))) say(k, depth + 1, `visibleWhen(${sent(k, mm[1])})`);
        else if ((mm = k.text.match(/^enabled\s+when\s+(.+)$/))) say(k, depth + 1, `enabledWhen(${sent(k, mm[1])})`);
        else if ((mm = k.text.match(/^tone\s+([a-z]+)(?:\s+when\s+(.+))?$/))) say(k, depth + 1, `tone(${mm[1]}${mm[2] ? `, when = ${sent(k, mm[2])}` : ""})`);
        else if ((mm = k.text.match(re(`look\\s+(${STR})`)))) say(k, depth + 1, `look(${text(mm[1])})`);
        else element(k, depth + 1);
      }
    });
  };

  // ---------------------------------------------------------------- blocks

  const derived = (c: Line, depth: number) => {
    const dm = c.text.match(new RegExp(`^(${DECL})\\s*(?::\\s*([^=]+?))?\\s*=\\s*(.+)$`)) ?? fail(c, "not a derived value");
    say(c, depth, `let(${path(dm[1])}${dm[2] ? `, ${type(dm[2], c)}` : ""}, ${sent(c, dm[3])})`);
  };
  const VERB = "[a-z]+";
  /** The blocks an app and a component share. */
  const block = (n: Line, depth: number): boolean => {
    const t = n.text;
    let m: RegExpMatchArray | null;
    if (t === "state") open(n, depth, "state", () => n.children.forEach((c) => (/^stored\s+/.test(c.text) ? field(c, depth + 1, "stored", c.text.replace(/^stored\s+/, "")) : field(c, depth + 1, "has"))));
    else if (t === "derive") open(n, depth, "derive", () => n.children.forEach((c) => derived(c, depth + 1)));
    else if (t === "screen") open(n, depth, "screen", () => n.children.forEach((c) => element(c, depth + 1)));
    else if ((m = t.match(re(`screen\\s+(${LOWER})\\s+(${STR})`))))
      open(n, depth, `screen(${m[1]}, ${text(m[2])})`, () =>
        n.children.forEach((c) => {
          const pm = c.text.match(re(`path\\s+(${LOWER})\\s*:\\s*(.+)`));
          if (pm) say(c, depth + 1, `path(${pm[1]}, ${type(pm[2], c)})`);
          else element(c, depth + 1);
        }),
      );
    else if ((m = t.match(re(`on\\s+(${VERB})(?:\\s+(${QN}))?`)))) open(n, depth, `on(${m[1]}${m[2] ? `, ${path(m[2])}` : ""})`, () => body(n.children, depth + 1));
    else if (t === "always") open(n, depth, "always", () => n.children.forEach((c) => say(c, depth + 1, c.text.startsWith("- ") ? `rule(${sent(c, c.text.slice(2))})` : step(c))));
    else if ((m = t.match(/^rules(?:\s+by\s+(\S+))?$/))) open(n, depth, `rules${m[1] ? `(by = ${m[1]})` : ""}`, () => n.children.forEach((c) => (c.text.startsWith("- ") ? say(c, depth + 1, `rule(${sent(c, c.text.slice(2))})`) : fail(c, "not a rule"))));
    else if ((m = t.match(re(`example\\s+(${STR})`)))) open(n, depth, `example(${text(m[1])})`, () => n.children.forEach((c) => say(c, depth + 1, step(c))));
    else return false;
    return true;
  };
  /** A line of a component's `contract` block: a port with its type and its sentence, the elements it lists, or its proof. */
  const port = (n: Line, depth: number) => {
    let m: RegExpMatchArray | null;
    if ((m = n.text.match(new RegExp(`^param\\s+(${LOWER})\\s*:\\s*([A-Za-z][\\w ]*?)\\s+(${STR})(?:\\s*=\\s*(.+))?$`)))) {
      let def: string | undefined;
      if (m[4] !== undefined) {
        const v = m[4].trim();
        const parts = splitTop(v);
        def = re(DECL).test(v) && !["true", "false", "nothing"].includes(v) ? path(v) : parts.length > 1 ? `listOf(${parts.map((x) => lit(x, n)).join(", ")})` : lit(v, n);
      }
      say(n, depth, `param(${m[1]}, ${type(m[2], n)}, ${text(m[3])}${def !== undefined ? `, default = ${def}` : ""})`);
    } else if ((m = n.text.match(new RegExp(`^(provides|event)\\s+(${LOWER})\\s*:\\s*([A-Za-z][\\w ]*?)\\s+(${STR})$`)))) say(n, depth, `${m[1]}(${m[2]}, ${type(m[3], n)}, ${text(m[4])})`);
    else if ((m = n.text.match(re(`operation\\s+(${LOWER})\\s+(${STR})`)))) {
      const head = `operation(${m[1]}, ${text(m[2])})`;
      const params = () =>
        n.children.forEach((x) => {
          const pm = x.text.match(re(`param\\s+(${LOWER})\\s*:\\s*(.+)`)) ?? fail(x, "not a param of an operation");
          say(x, depth + 1, `param(${pm[1]}, ${type(pm[2], x)})`);
        });
      n.children.length ? open(n, depth, head, params) : say(n, depth, head);
    } else if (n.text === "screen")
      open(n, depth, "screen", () =>
        n.children.forEach((x) => {
          const em = x.text.match(re(`([a-z]+)\\s+(${LOWER})`)) ?? fail(x, "not an element of a contract");
          say(x, depth + 1, `${em[1]}(${em[2]})`);
        }),
      );
    // Its proof: `always` checks and examples, which name ports and listed elements only.
    else if (n.text === "always" || /^example\s/.test(n.text)) block(n, depth) || fail(n, "not something a contract holds");
    else fail(n, "not something a contract holds");
  };
  const component = (n: Line, depth: number, m: RegExpMatchArray) => {
    const of = m[2]?.split(",").map((x) => x.trim());
    const head = `component(${m[1]}${m[4] ? `, ${text(m[4])}` : ""}${of ? `, of = ${of.length > 1 ? `listOf(${of.join(", ")})` : of[0]}` : ""}${m[3] ? `, as = ${m[3]}` : ""})`;
    if (!n.children.length) return say(n, depth, head);
    open(n, depth, head, () => {
      for (const c of n.children) {
        let om: RegExpMatchArray | null;
        if (re(STR).test(c.text)) say(c, depth + 1, `look(${text(c.text)})`);
        else if (c.text === "contract") open(c, depth + 1, "contract", () => c.children.forEach((x) => port(x, depth + 2)));
        else if ((om = c.text.match(re(`implements\\s+(${BUNDLE})`)))) say(c, depth + 1, `implements(${om[1]})`);
        else if ((om = c.text.match(re(`operation\\s+(${LOWER})`)))) open(c, depth + 1, `operation(${om[1]})`, () => body(c.children, depth + 2));
        else if (c.text.startsWith("param")) param(c, depth + 1, true);
        else if (/^examples\s+with$/.test(c.text))
          open(c, depth + 1, "examplesWith", () => {
            for (const x of c.children) {
              if (/^(record|choice|union)\s/.test(x.text)) top(x, depth + 2);
              else if (/^stored\s+[a-z]\w*\s*:/.test(x.text)) field(x, depth + 2, "stored", x.text.replace(/^stored\s+/, ""));
              else if (/^[a-z]\w*\s*:/.test(x.text)) field(x, depth + 2, "has");
              else if (re(LOWER).test(x.text) && x.children.length) open(x, depth + 2, `fill(${x.text})`, () => x.children.forEach((e) => element(e, depth + 3)));
              else binding(x, depth + 2);
            }
          });
        else if (!block(c, depth + 1)) fail(c, "not something a component holds");
      }
    });
  };
  const COMPONENT = `component\\s+(${UPPER})(?:\\s+of\\s+(${UPPER}(?:\\s*,\\s*${UPPER})*))?(?:\\s+as\\s+([a-z]+))?(?:\\s+(${STR}))?`;

  const endpoint = (n: Line, depth: number, head: string) =>
    !n.children.length ? say(n, depth, head) : open(n, depth, head, () => {
      for (const c of n.children) {
        let m: RegExpMatchArray | null;
        if ((m = c.text.match(re(`(path|query|body)\\s+(${LOWER})\\s*:\\s*(.+)`)))) say(c, depth + 1, `${m[1]}(${m[2]}, ${type(m[3], c)})`);
        else if ((m = c.text.match(/^answers\s+([1-5]\d\d)(?:\s+(.+))?$/))) say(c, depth + 1, `answers(${m[1]}${m[2] ? `, ${type(m[2], c)}` : ""})`);
        else if ((m = c.text.match(re(`effect\\s+(\\S+)(?:\\s+of\\s+@(${LOWER}))?`)))) say(c, depth + 1, `effect(${m[1]}${m[2] ? `, of = ${m[2]}` : ""})`);
        else if ((m = c.text.match(re(`undone\\s+by\\s+(${LOWER})(?:\\s+with\\s+(.+))?`)))) {
          const args = (m[2] ? m[2].split(/\s*,\s*/) : []).map((part) => {
            const am = part.match(re(`(${LOWER})\\s*=\\s*(@[a-z][\\w.]*)`));
            return am ? `${am[1]} = ${dq(am[2])}` : fail(c, `\`${part}\` is not \`name = @reference\``);
          });
          say(c, depth + 1, `undoneBy(${[m[1], ...args].join(", ")})`);
        } else if ((m = c.text.match(/^returns\s+(.+)$/))) say(c, depth + 1, `returns(${type(m[1], c)})`);
        else body([c], depth + 1);
      }
    });

  const refined = (n: Line, m: RegExpMatchArray, d: number) => {
    const [, name, base, rule] = m;
    let rm: RegExpMatchArray | null;
    let args: string;
    if ((rm = rule.match(/^matching\s+\/(.+)\/$/))) {
      // A pattern is written as it is; only its quotes are escaped. One the string could not hold goes between three quotes.
      args = /\$\{|\\$/.test(rm[1]) || rm[1].includes('"""') ? fail(n, "this pattern cannot be written between quotes") : `matching = "${rm[1].replace(/"/g, '\\"')}"`;
      if (rm[1].includes('\\"')) fail(n, 'a pattern with `\\"` cannot be written between quotes');
    } else if ((rm = rule.match(/^of\s+(\d+)\s+(.+)$/)) && !/^length\b/.test(rm[2])) {
      const words = rm[2].trim().replace(/\s+/g, " ");
      const from = words.match(re(`from\\s+(${STR})`));
      args = `count = ${rm[1]}, ${from ? `chars = ${text(from[1])}` : `alphabet = ${dq(words)}`}`;
    } else if ((rm = rule.match(/^of\s+length\s+(?:(\d+)\s+to\s+(\d+)|at\s+most\s+(\d+)|at\s+least\s+(\d+))$/))) {
      const lo = rm[1] ?? rm[4];
      const hi = rm[2] ?? rm[3];
      args = [lo !== undefined ? `minLength = ${lo}` : "", hi !== undefined ? `maxLength = ${hi}` : ""].filter(Boolean).join(", ");
    } else if ((rm = rule.match(/^(?:from\s+(-?\d+(?:\.\d+)?))?\s*(?:to\s+(-?\d+(?:\.\d+)?))?$/)) && (rm[1] || rm[2])) {
      args = [rm[1] ? `min = ${number(rm[1])}` : "", rm[2] ? `max = ${number(rm[2])}` : ""].filter(Boolean).join(", ");
    } else return fail(n, "not a refined type");
    say(n, d, `refined(${name}, ${base}, ${args})`);
  };

  // ---------------------------------------------------------------- the top of a spec

  /** What the file is: an app's `contract` block holds a service's ports, a layer's its params and what it provides. */
  const kind = roots[0]?.text.match(/^([a-z]+)\s/)?.[1];
  // A contract of its own that holds the ports of a component: its lines are those of a component's `contract` block.
  const ofComponent = kind === "contract" && roots.some((r, i) => i > 0 && /^(param|provides|operation)\s|^screen$/.test(r.text));
  const top = (n: Line, d = 1) => {
    const t = n.text;
    let m: RegExpMatchArray | null;
    if (ofComponent && /^(param|provides|event|operation|example)\s|^(screen|always)$/.test(t)) port(n, d);
    else if ((m = t.match(re(`import\\s+(${BUNDLE}(?:\\.${UPPER})?)(?:\\s+as\\s+(${UPPER}))?`)))) say(n, d, `import(${m[1]}${m[2] ? `, as = ${m[2]}` : ""})`);
    else if ((m = t.match(re(`uses\\s+(${BUNDLE})\\s+as\\s+(${LOWER})(?:\\s+only\\s+(.+))?`)))) {
      const only = m[3]?.split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      const head = `uses(${m[1]}, as = ${m[2]}${only ? `, only = ${only.length > 1 ? `listOf(${only.join(", ")})` : only[0]}` : ""})`;
      if (!n.children.length) return say(n, d, head);
      open(n, d, head, () => {
        for (const c of n.children) {
          const lm = c.text.match(re(`through\\s+(${LOWER}(?:\\.${LOWER})+)`));
          if (lm) c.children.length ? open(c, d + 1, `through(${lm[1]})`, () => c.children.forEach((b) => binding(b, d + 2))) : say(c, d + 1, `through(${lm[1]})`);
          else fail(c, "not something `uses` holds");
        }
      });
    } else if ((m = t.match(re(`(?:use|layer)\\s+(${LOWER})\\s*=\\s*(${LOWER}(?:\\.${LOWER})+)`)))) {
      const head = `behind(${m[1]}, ${m[2]})`;
      n.children.length ? open(n, d, head, () => n.children.forEach((c) => binding(c, d + 1))) : say(n, d, head);
    } else if (t === "contract" && kind === "layer")
      // A layer's ports: each with its type and its sentence.
      open(n, d, "contract", () => n.children.forEach((c) => (/^(param|provides)\s/.test(c.text) ? port(c, d + 1) : fail(c, "not a port of a layer"))));
    else if (t === "contract")
      // A service's contract: its events and its endpoints' signatures.
      open(n, d, "contract", () =>
        n.children.forEach((c) => {
          let cm: RegExpMatchArray | null;
          if ((cm = c.text.match(re(`endpoint\\s+(${LOWER})\\s+(GET|POST|PUT|PATCH|DELETE)\\s+(${STR})(?:\\s+(${STR}))?`)))) endpoint(c, d + 1, `endpoint(${cm[1]}, ${cm[2]}, ${text(cm[3])}${cm[4] !== undefined ? `, ${text(cm[4])}` : ""})`);
          else if ((cm = c.text.match(re(`event\\s+(${LOWER})\\s*:\\s*([^"]+?)(?:\\s+(${STR}))?`)))) say(c, d + 1, `event(${cm[1]}, ${type(cm[2], c)}${cm[3] !== undefined ? `, ${text(cm[3])}` : ""})`);
          else fail(c, "not a port of a service");
        }),
      );
    else if (t.startsWith("param ")) param(n, d, false);
    else if ((m = t.match(/^provides\s+(.+)$/))) field(n, d, "provides", m[1]);
    else if (kind === "app" && (m = t.match(re(`operation\\s+(${LOWER})`)))) open(n, d, `operation(${m[1]})`, () => body(n.children, d + 1));
    else if (/^before\s+every\s+request$/.test(t)) open(n, d, "beforeEveryRequest", () => body(n.children, d + 1));
    else if (/^after\s+every\s+answer$/.test(t)) open(n, d, "afterEveryAnswer", () => body(n.children, d + 1));
    else if (/^before\s+every\s+call$/.test(t)) open(n, d, "beforeEveryCall", () => body(n.children, d + 1));
    else if ((m = t.match(re(`operation\\s+(${LOWER})\\s+(${STR})`))))
      // A platform's operation: its params and the type it returns.
      open(n, d, `operation(${m[1]}, ${text(m[2])})`, () =>
        n.children.forEach((c) => {
          const pm = c.text.match(re(`param\\s+(${LOWER})\\s*:\\s*(.+)`));
          const rm = c.text.match(/^returns\s+(.+)$/);
          if (pm) say(c, d + 1, `param(${pm[1]}, ${type(pm[2], c)})`);
          else if (rm) say(c, d + 1, `returns(${type(rm[1], c)})`);
          else fail(c, "not something a platform's operation holds");
        }),
      );
    else if ((m = t.match(/^acts\s+as\s+@caller\s+with\s+header\s+@([a-z]\w*)\s*=\s*the\s+@([a-z]\w*)\s+of\s+the\s+[a-z]\w*\s+in\s+@([a-z]\w*)\s+whose\s+@([a-z]\w*)\s+is\s+@caller$/)))
      say(n, d, `actsAs(header = ${m[1]}, secret = ${m[2]}, in = ${m[3]}, owner = ${m[4]})`);
    else if (t === "access")
      open(n, d, "access", () => {
        for (const c of n.children) {
          const rm = c.text.match(re(`roles\\s*=\\s*(${LOWER})`));
          if (rm) say(c, d + 1, `roles(${rm[1]})`);
          else if (c.text.startsWith("- ")) say(c, d + 1, `rule(${sent(c, c.text.slice(2))})`);
          else fail(c, "not something `access` holds");
        }
      });
    else if (/^examples\s+with$/.test(t))
      open(n, d, "examplesWith", () =>
        n.children.forEach((c) => {
          // In an app: the module that answers a `uses`. In a layer: a param's value.
          const wm = c.text.match(re(`wire\\s+(${LOWER})\\s+(${STR})`));
          wm ? say(c, d + 1, `wire(${wm[1]}, ${text(wm[2])})`) : binding(c, d + 1);
        }),
      );
    else if ((m = t.match(re(`(implements|extends)\\s+(${BUNDLE})`)))) say(n, d, `${m[1]}(${m[2]})`);
    else if (t.startsWith("override ") || t.startsWith("add to ") || t.startsWith("drop ")) refinement(n);
    else if ((m = t.match(/^profile\s+([a-z]+)$/))) say(n, d, `profile(${m[1]})`);
    else if ((m = t.match(re(`endpoint\\s+(${LOWER})\\s+(GET|POST|PUT|PATCH|DELETE)\\s+(${STR})(?:\\s+(${STR}))?`)))) endpoint(n, d, `endpoint(${m[1]}, ${m[2]}, ${text(m[3])}${m[4] !== undefined ? `, ${text(m[4])}` : ""})`);
    else if ((m = t.match(re(`endpoint\\s+(${LOWER})`)))) endpoint(n, d, `endpoint(${m[1]})`);
    else if ((m = t.match(re(`event\\s+(${LOWER})\\s*:\\s*([^"]+?)(?:\\s+(${STR}))?`)))) say(n, d, `event(${m[1]}, ${type(m[2], n)}${m[3] !== undefined ? `, ${text(m[3])}` : ""})`);
    else if ((m = t.match(/^sizes\s+(.+)$/))) say(n, d, `sizes(${m[1].split(/\s*\|\s*/).map((w) => w.trim()).join(", ")})`);
    else if ((m = t.match(/^examples\s+start\s+at\s+(\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2})?)$/))) say(n, d, `examplesStartAt(${dq(m[1])})`);
    else if ((m = t.match(/^every\s+(\d+(?:ms|s|m|h|d))$/))) open(n, d, `every(${m[1]})`, () => body(n.children, d + 1));
    else if ((m = t.match(/^every\s+endpoint\s+answers\s+([1-5]\d\d)(?:\s+(.+))?$/))) say(n, d, `everyEndpoint { answers(${m[1]}${m[2] ? `, ${type(m[2], n)}` : ""}) }`);
    else if (/^language\s/.test(t)) return; // written once, at the top of the block
    else if ((m = t.match(new RegExp(`^type\\s+(${UPPER})\\s*=\\s*(Text|Int|Decimal)\\s+(.+)$`)))) refined(n, m, d);
    else if ((m = t.match(re(`record\\s+(${UPPER})(?:\\s*\\{\\s*\\})?`)))) {
      const head = `record(${m[1]})`;
      n.children.length ? open(n, d, head, () => n.children.forEach((c) => (/^key\s+/.test(c.text) ? field(c, d + 1, "key", c.text.replace(/^key\s+/, "")) : field(c, d + 1, "has")))) : say(n, d, head);
    } else if ((m = t.match(re(`choice\\s+(${UPPER})\\s*(?::\\s*(.*))?`)))) {
      const raws = [...(m[2]?.trim() ? splitTop(m[2], "|") : []), ...n.children.map((c) => c.text)];
      const values = raws.map((raw) => {
        const vm = raw.trim().match(re(`(${UPPER})(?:\\s+(${STR}))?(?:\\s*=\\s*(${STR}))?`)) ?? fail(n, `\`${raw}\` is not a choice value`);
        const args = [vm[2] !== undefined ? text(vm[2]) : "", vm[3] !== undefined ? `wire = ${text(vm[3])}` : ""].filter(Boolean);
        return args.length ? `${vm[1]}(${args.join(", ")})` : vm[1];
      });
      const one = `choice(${[m[1], ...values].join(", ")})`;
      if (one.length <= 110 && !n.children.length) say(n, d, one);
      else (say({ ...n, note: undefined }, d, `choice(${m[1]},${n.note ? `  // ${n.note}` : ""}`), values.forEach((v, i) => out.push(`${pad(d + 1)}${v}${i < values.length - 1 ? "," : ""}`)), out.push(`${pad(d)})`));
    } else if ((m = t.match(re(`union\\s+(${UPPER})(?:\\s+by\\s+(${LOWER}))?\\s*:\\s*(.*)`)))) {
      const variants = splitTop(m[3], "|").map((raw) => {
        const vm = raw.trim().match(re(`(${UPPER})(?:\\s*=\\s*(${STR}))?`)) ?? fail(n, `\`${raw}\` is not a variant`);
        return vm[2] !== undefined ? `${vm[1]}(wire = ${text(vm[2])})` : vm[1];
      });
      say(n, d, `union(${[m[1], ...variants].join(", ")}${m[2] ? `, by = ${m[2]}` : ""})`);
    } else if (t === "design")
      open(n, d, "design", () => {
        for (const c of n.children) {
          let dm: RegExpMatchArray | null;
          if ((dm = c.text.match(re(`look\\s+(${STR})`)))) say(c, d + 1, `look(${text(dm[1])})`);
          else if ((dm = c.text.match(/^([a-z]+)\s*:\s*([a-z]+)$/))) say(c, d + 1, COLOR_ROLES.includes(dm[1]) ? `color(${dm[1]}, ${dm[2]})` : ["font", "radius", "density"].includes(dm[1]) ? `${dm[1]}(${dm[2]})` : fail(c, "not a design setting"));
          else fail(c, "not a design line");
        }
      });
    else if ((m = t.match(re(COMPONENT)))) component(n, d, m);
    else if ((m = t.match(/^clock\s+every\s+(\S+)$/))) say(n, d, `clock(${m[1]})`);
    else if (!block(n, d)) fail(n, "not something a spec holds");
  };
  const refinement = (n: Line) => {
    const t = n.text;
    const d = 1;
    let m: RegExpMatchArray | null;
    const wrap = (inner: () => void) => (lead(n, d), out.push(`${pad(d)}override {`), inner(), out.push(`${pad(d)}}`));
    const bare = { ...n, above: [], gap: false };
    if (/^override\s+(heading|text|field|button|checkbox|select|list|section|progress|use)\s/.test(t)) wrap(() => element({ ...bare, text: t.slice("override ".length) }, d + 1));
    else if (t === "override derive") wrap(() => n.children.forEach((c) => derived(c, d + 1)));
    else if (t === "override state") wrap(() => n.children.forEach((c) => field(c, d + 1, "has")));
    else if (/^override\s+on\s/.test(t)) wrap(() => void block({ ...bare, text: t.slice("override ".length) }, d + 1));
    else if ((m = t.slice("override ".length).match(re(COMPONENT))) && t.startsWith("override ")) wrap(() => component(bare, d + 1, m!));
    else if ((m = t.match(re(`add\\s+to\\s+(${QN})(?:\\s+after\\s+(${QN}))?`)))) open(n, d, `addTo(${path(m[1])}${m[2] ? `, after = ${path(m[2])}` : ""})`, () => n.children.forEach((c) => element(c, d + 1)));
    else if ((m = t.match(re(`drop\\s+element\\s+(${QN})`)))) say(n, d, `dropElement(${path(m[1])})`);
    else if ((m = t.match(re(`drop\\s+example\\s+(${STR})`)))) say(n, d, `dropExample(${text(m[1])})`);
    else if ((m = t.match(re(`drop\\s+on\\s+([a-z]+)\\s+(${QN})`)))) say(n, d, `dropHandler(${m[1]}, ${path(m[2])})`);
    else fail(n, "not a refinement");
  };

  // ---------------------------------------------------------------- the file

  const [head, ...restNodes] = roots;
  const hm = head?.text.match(new RegExp(`^(app|bundle|contract|layer|platform)\\s+(\\S+?)(?:\\s+of\\s+(${UPPER}(?:\\s*,\\s*${UPPER})*))?$`));
  if (!head || !hm) throw new CannotPrint(head?.line ?? 1, "a spec starts with `app(Name)` (or `bundle`, `contract`, `layer`, `platform`)");
  lead(head, 0, true);
  const of = hm[3]?.split(",").map((x) => x.trim());
  out.push(`${hm[1]}(${hm[2]}${of ? `, of = ${of.length > 1 ? `listOf(${of.join(", ")})` : of[0]}` : ""}) {${head.note ? `  // ${head.note}` : ""}`);
  for (const c of head.children) {
    if (!re(STR).test(c.text)) fail(c, "the purpose is one or more texts");
    say(c, 1, `purpose(${text(c.text)})`);
  }
  out.push(`${pad(1)}language(${LANGUAGE})`);
  for (const n of restNodes) top(n);
  for (const c of trailing) out.push(pad(1) + (c ? `// ${c}` : "//"));
  out.push("}");
  return out.join("\n") + "\n";
}
