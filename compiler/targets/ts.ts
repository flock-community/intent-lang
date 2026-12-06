// Target: TypeScript (strict). The generated interface (spec.ts), the entries (browser, tests),
// what the prompt says about TypeScript, the toolchain, and a test session on a compiled build.
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { App, Element, Literal, Type } from "../ast.ts";
import { usesClock } from "../refs.ts";
import { buildSites, usesDraws, type DrawSite } from "../draws.ts";
import { codeSize } from "../alphabets.ts";
import { LINE_BASE } from "../ast.ts";
import { typeDesc } from "../api.ts";
import { callDescs, clientEndpoints, clientEvents, eventsByAlias, eventWireTypes, gated, hasClients, hasThrough, throughs, undoables } from "../calls.ts";
import { mangle, cap, cellFor, copyCallsRuntime, copyDrawRuntime, dataField, doc, events, nestedLists, refLookups, hasData, hasInvariants, hasScreens, hasStored, html, startsAfterRestore, ident, lowerFirst, q, ROOT, rowKeyed, selectChoice, storedDefaults, storedTypes, typeName, copyFocusRuntime, semanticsOf, toneField, usesInstant, usesJson, jsonCode, jsonArgs, writeThrough, type TableLit } from "./shared.ts";
import { canonicalJson, literalJson } from "../words.ts";
import { bin, clean, run } from "../tools.ts";
import type { Session, TargetModule } from "./target.ts";

export function tsLiteral(l: Literal): string {
  switch (l.k) {
    case "text": return q(l.v);
    case "number": return l.raw;
    case "bool": return String(l.v);
    case "emptyList": return "[]";
    case "nothing": return "null";
    case "value": return q(l.v);
    case "date": return q(l.v);
    case "dateTime": return q(l.v);
    case "instant": return q(l.v);
    case "table": return "[]";
    case "list": case "record": throw new Error("a list or record value needs its type: tsValue");
  }
}

/** A literal of a type: a row's inner list in a seed table (`[{ id = 1, label = "Milk" }]`), each record with its defaults filled in. */
export function tsValue(app: App, l: Literal, t: Type): string {
  const inner = t.k === "Maybe" ? t.of : t;
  // A Json literal: its JSON, keys in order (§9.22); nothing is null.
  if (inner.k === "Json") return jsonCode(canonicalJson(literalJson(l)), "ts");
  if (l.k === "list" && inner.k === "List") return `[${l.items.map((x) => tsValue(app, x, inner.of)).join(", ")}]`;
  if (l.k === "record" && inner.k === "Map") return `{ ${l.fields.map((f) => `${q(f.name)}: ${tsValue(app, f.value, inner.of)}`).join(", ")} }`;
  if (l.k === "record" && inner.k === "Named") {
    const rec = app.records.find((r) => r.name === inner.name);
    if (rec) return `{ ${rec.fields.map((f) => `${f.name}: ${tsValue(app, l.fields.find((x) => x.name === f.name)?.value ?? f.default ?? { k: "nothing" }, f.type)}`).join(", ")} }`;
  }
  return tsLiteral(l);
}

// ---------------------------------------------------------------- Elm

/** The app's data as TypeScript: every state field, for the checks in `always`. */
export function tsData(app: App): string {
  const stored = app.state.filter((f) => f.stored);
  return `/** The app's data${hasInvariants(app) ? ", for the checks in \`always\`" : ""}${stored.length ? `${hasInvariants(app) ? " and" : ","} to save what is stored` : ""}: every state field, as in the spec. \`data(model)\` in the app module fills it. */\nexport type Data = { ${app.state.map((f) => `${dataField(f.name)}: ${tsType(f.type)}`).join("; ")} };\n\n${
    stored.length
      ? `/** The state that survives a restart (\`stored\` in the spec). \`restore(saved, model)\` in the app module puts it into a freshly started model. */\nexport type Stored = { ${stored.map((f) => `${dataField(f.name)}: ${tsType(f.type)}`).join("; ")} };\n\n`
      : ""
  }`;
}

/** Which fields of the data a restart keeps (for the harness: localStorage, a data file). */
export const tsStoredFields = (app: App) => `/** The stored fields and their types: saved data is migrated to these, and what cannot be migrated keeps the default below. */\nexport const storedFields: Record<string, TypeDesc> = { ${storedTypes(app)} };\n/** The spec's defaults for the stored fields: what a field that cannot be migrated keeps. */\nexport const storedDefaults: Record<string, unknown> = { ${storedDefaults(app)} };\n\n`;

export function tsType(t: Type): string {
  switch (t.k) {
    case "Text": return "string";
    case "Int":
    case "Decimal": return "number";
    case "Bool": return "boolean";
    case "Date": return "Date";
    case "DateTime": return "DateTime";
    case "Instant": return "Instant";
    case "List": return `${tsAtom(t.of)}[]`;
    case "Maybe": return `${tsType(t.of)} | null`;
    case "Map": return `Record<string, ${tsType(t.of)}>`;
    case "Json": return "Json";
    case "Named": return mangle(t.name);
    case "Ref": return t.key ? tsType(t.key) : "unknown";
  }
}

export const tsAtom = (t: Type) => (t.k === "Maybe" ? `(${tsType(t)})` : tsType(t));

/** Records, choices and table seeds: the domain, shared by every profile. */
export function tsDomain(app: App): string {
  const out: string[] = [];
  out.push(`/** A day, "YYYY-MM-DD", and a moment to the minute, "YYYY-MM-DDTHH:MM" (local time). Compare and sort them as text; compute with Fmt. */\nexport type Date = string;\nexport type DateTime = string;\n/** The clock: @now and @today in the spec${app.sizes ? ", and @size: the size the host shows the app at" : ""}. */\nexport type Clock = { now: DateTime; today: Date${app.sizes ? "; size: Size" : ""} };\n\n`);
  if (usesJson(app)) out.push(`/** A JSON value the spec does not own (\`Json\`): whatever another system sends or expects there. Hold it, pass it on, compare it with \`sameJson\`; never read into it. The harness hands it over canonical (every object's keys in order, at every depth), so where a job's state screen shows one, its text is \`JSON.stringify(v)\`. */\nexport type Json = null | boolean | number | string | Json[] | { [key: string]: Json };\n/** Whether two Json values are the same JSON (both canonical: the same text). */\nexport const sameJson = (a: Json, b: Json): boolean => JSON.stringify(a) === JSON.stringify(b);\n\n`);
  if (usesInstant(app)) out.push(`/** An instant on the world's clock, in UTC to the second: "YYYY-MM-DDTHH:MM:SSZ". The harness reads every ISO 8601 form with a zone into this one, so compare and sort them as text. */\nexport type Instant = string;\n\n`);
  for (const r of app.refined ?? []) {
    if (r.code) {
      // A code: exactly n characters of its alphabet; read as the alphabet says (the harness's reader).
      const unamb = r.code.alphabet === "unambiguous letters and digits";
      out.push(`/** A code: ${r.code.n} characters from ${doc(q(r.code.chars))} (${codeSize(r.code.n, r.code.chars)}): see is${r.name} and read${r.name}. */\nexport type ${mangle(r.name)} = string;\n`);
      out.push(`/** Whether a text is a valid ${r.name}${unamb ? " (read forgivingly: lower case, o for 0, i and l for 1, hyphens ignored)" : ""}. */\nexport function is${r.name}(s: string): boolean {\n  return read${r.name}(s) !== null;\n}\n\n`);
      // The same reading as the runtime's (api.ts readCode, Elm Draw.readCode): tests/random.test.ts holds them together.
      out.push(`/** The ${r.name} a text is, in its normal form${unamb ? ' (capitals: "k7mq-or1z" is "K7MQ0R1Z")' : ""}, or null when it is not one. Keep this form, never the text as typed. */\nexport function read${r.name}(s: string): ${mangle(r.name)} | null {\n  const t = ${unamb ? `s.replace(/-/g, "").toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1")` : "s"};\n  return [...t].length === ${r.code.n} && [...t].every((c) => ${q(r.code.chars)}.includes(c)) ? t : null;\n}\n\n`);
      continue;
    }
    out.push(`/** A ${r.base === "Text" ? "text" : "number"} with a rule: see is${r.name}. */\nexport type ${mangle(r.name)} = ${r.base === "Text" ? "string" : "number"};\n`);
    if (r.pattern !== undefined) out.push(`/** Whether a text is a valid ${r.name}. */\nexport function is${r.name}(s: string): boolean {\n  return new RegExp(${q(`^(?:${r.pattern})$`)}).test(s);\n}\n\n`);
    else if (r.base === "Text") out.push(`/** Whether a text is a valid ${r.name}: its length in characters. */\nexport function is${r.name}(s: string): boolean {\n  return ${[r.minLength !== undefined ? `[...s].length >= ${r.minLength}` : "", r.maxLength !== undefined ? `[...s].length <= ${r.maxLength}` : ""].filter(Boolean).join(" && ") || "true"};\n}\n\n`);
    else out.push(`/** Whether a number is a valid ${r.name}. */\nexport function is${r.name}(n: number): boolean {\n  return ${[r.min !== undefined ? `n >= ${r.min}` : "", r.max !== undefined ? `n <= ${r.max}` : ""].filter(Boolean).join(" && ") || "true"};\n}\n\n`);
  }
  for (const r of app.records) {
    // A union (1.1): one of its records, with the tag field saying which (the record's own name).
    if (r.union) out.push(`/** One of ${r.union.variants.join(", ")}, told apart by \`${r.union.tag}\`. */\nexport type ${mangle(r.name)} = ${r.union.variants.map((v) => `({ ${r.union!.tag}: ${q(v)} } & ${mangle(v)})`).join(" | ")};\n\n`);
    else out.push(`export type ${mangle(r.name)} = ${r.fields.length ? `{ ${r.fields.map((f) => `${f.name}: ${tsType(f.type)}`).join("; ")} }` : "Record<string, never>"};\n\n`);
  }
  // Following a reference: the row is found in its home list when it is read (null: it is gone).
  const refs = refLookups(app);
  for (const b of refs.byKey) out.push(`/** Following a \`ref ${b.record}\`: the ${b.record} in \`${b.list}\` whose \`${b.key}\` is the key, or null when there is none (it was removed). */\nexport function ${b.fn}(rows: ${mangle(b.record)}[], key: ${tsType(b.keyType)}): ${mangle(b.record)} | null {\n  return rows.find((r) => r.${b.key} === key) ?? null;\n}\n\n`);
  for (const f of refs.fields) out.push(`/** \`its @${f.field}'s …\` on a ${f.holder}: the ${f.record} it points at, in \`${f.list}\`; null when there is none. */\nexport function ${f.fn}(rows: ${mangle(f.record)}[], row: ${mangle(f.holder)}): ${mangle(f.record)} | null {\n  return ${f.optional ? `row.${f.field} === null ? null : ` : ""}${f.byKey}(rows, row.${f.field});\n}\n\n`);
  for (const c of app.choices) {
    out.push(`export type ${mangle(c.name)} = ${c.values.map(q).join(" | ")};\n`);
    out.push(`export const ${lowerFirst(c.name)}Values: ${mangle(c.name)}[] = [${c.values.map(q).join(", ")}];\n`);
    out.push(`/** The text users see for a value. */\nexport const ${lowerFirst(c.name)}Labels: Record<${mangle(c.name)}, string> = { ${c.values.map((v) => `${v}: ${q(c.labels[v])}`).join(", ")} };\n\n`);
  }
  for (const f of app.state)
    if (f.default?.k === "table") {
      const rec = app.records.find((r) => f.type.k === "List" && f.type.of.k === "Named" && r.name === f.type.of.name)!;
      out.push(`/** Initial value of state \`${f.name}\` (the table in the spec). */\nexport const ${f.name}Initial: ${mangle(rec.name)}[] = [\n${f.default.rows.map((row) => `  { ${rec.fields.map((rf) => `${rf.name}: ${tsValue(app, cellFor(f.default as TableLit, row, rf.name) ?? rf.default ?? { k: "nothing" }, rf.type)}`).join(", ")} },`).join("\n")}\n];\n\n`);
    }
  out.push(tsNested(app));
  return out.join("");
}

/**
 * The draws (v69): one function per place a sentence draws a random value, keyed by that place
 * (`roll1`: the first draw in `on click roll`). The harness makes the values from the event's seed
 * (runtime draw.ts); the app calls the function where its sentence runs, and never makes randomness.
 */
export function tsDraws(app: App): string {
  const sites = buildSites(app);
  if (!sites.length) return "";
  const conv = (s: DrawSite, v: string) => (s.space?.k === "int" ? `Number(${v})` : s.space?.k === "names" ? `${v} as ${mangle(s.type!)}` : v);
  const item = (s: DrawSite) => (s.item ? tsAtom(s.item) : "unknown");
  const params = (s: DrawSite, ...more: string[]) => [...(s.row ? ["row: number"] : []), ...more].join(", ");
  const row = (s: DrawSite) => (s.row ? "row" : "0");
  const sig = (s: DrawSite): string => {
    switch (s.form) {
      case "one": return `(${params(s)}): ${mangle(s.type!)}`;
      case "many": return `(${params(s, "n: number")}): ${mangle(s.type!)}[]`;
      case "notAmong": return `(${params(s, `taken: ${mangle(s.type!)}[]`)}): ${mangle(s.type!)}${s.maybe ? " | null" : ""}`;
      case "pick": return `(${params(s, `xs: ${item(s)}[]`)}): ${item(s)} | null`;
      case "shuffle": return `(${params(s, `xs: ${item(s)}[]`)}): ${item(s)}[]`;
    }
  };
  const body = (s: DrawSite): string => {
    const sp = JSON.stringify(s.space ?? null);
    switch (s.form) {
      case "one": return conv(s, `drawOne(src, ${q(s.id)}, ${row(s)}, 0, ${sp})`);
      case "many": return `drawMany(src, ${q(s.id)}, ${row(s)}, n, ${sp}).map((v) => ${conv(s, "v")})`;
      case "notAmong": {
        const v = `drawNotAmong(src, ${q(s.id)}, ${row(s)}, ${sp}, taken.map(String))`;
        return s.maybe ? `{\n      const v = ${v};\n      return v === null ? null : ${conv(s, "v")};\n    }` : conv(s, `(${v} ?? "")`);
      }
      case "pick": return `drawPick(src, ${q(s.id)}, ${row(s)}, xs)`;
      case "shuffle": return `drawShuffle(src, ${q(s.id)}, ${row(s)}, xs)`;
    }
  };
  const drawDoc = (s: DrawSite) => `  /** ${s.unit}, line ${s.line % LINE_BASE}: \`${doc(s.phrase)}\`${s.row ? "; `row`: the index of the loop's row (0 for the first)" : ""}${s.form === "notAmong" ? `; never one of \`taken\`${s.maybe ? ", null when every one is taken" : ""}` : s.form === "pick" ? "; null for an empty list" : s.form === "many" ? "; `n` values, which may repeat" : ""}${s.unit.startsWith("derive ") ? "; drawn once per event: every later read in the same event gives the same value" : ""}. */\n`;
  // A derived value that draws is drawn once per event (a request, a run of recurring work): its first
  // read draws, every later read in the event gets that value, also when what it excludes changed.
  const derived = (s: DrawSite) => s.unit.startsWith("derive ");
  const fn = (s: DrawSite) => (derived(s) ? `kept(${q(s.id)}, () => ${body(s)})` : body(s));
  const keeps = sites.some(derived) ? `  /** A derived value's draw: the first read in this event draws, every later read gets the same value. */\n  const values = new Map<string, unknown>();\n  const kept = <T,>(id: string, draw: () => T): T => {\n    if (!values.has(id)) values.set(id, draw());\n    return values.get(id) as T;\n  };\n` : "";
  return `import { drawMany, drawNotAmong, drawOne, drawPick, drawShuffle, type Source } from "./draw.ts";

/** The draws of one event (a random value in the spec): one function per place a sentence draws, named after its handler (or endpoint, derived value, recurring work) and its place there. The harness makes the values; call a function exactly where its sentence runs, once per value the sentence needs. */
export type Draws = {
${sites.map((s) => `${drawDoc(s)}  ${s.id}${sig(s)};`).join("\n")}
};

/** The draws of an event, from its seed (the harness's; the app never calls this). */
export function drawsFrom(src: Source): Draws {
${keeps}  return {
${sites.map((s) => `    ${s.id}: (${params(s, ...(s.form === "many" ? ["n: number"] : s.form === "notAmong" ? [`taken: ${mangle(s.type!)}[]`] : s.form === "pick" || s.form === "shuffle" ? [`xs: ${item(s)}[]`] : []))}) => ${fn(s)},`).join("\n")}
  };
}

`;
}

/**
 * Lists inside rows: the key of each row as \`view\` gives it (the record's key, else its place in its
 * list), and the update of one inner row found by its outer row's key and its own. The harness owns
 * these, so the model never writes the nested update (typing into a field inside an inner row, a
 * toggle, "set that item's @done", "remove that item from that task's @items").
 */
export function tsNested(app: App): string {
  const nested = nestedLists(app);
  if (!nested.length) return "";
  const out: string[] = [];
  const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
  for (const { record: r, key } of rowKeyed(app)) {
    const k = key ? keyString(app, key.type, `r.${key.name}`) : "String(i)";
    out.push(`/** The key of ${/^[AEIOU]/.test(r.name) ? "an" : "a"} ${r.name}'s row: ${key ? `its \`${key.name}\`` : "its place in its list"}. Give every row of a list of ${r.name}s this key in \`view\`: row events carry it. */\nexport function ${lower(r.name)}RowKey(r: ${mangle(r.name)}, i: number): string {\n  return ${k};\n}\n\n`);
  }
  for (const n of nested) {
    const O = n.outer.name, I = n.inner.name, F = n.field;
    const Fc = F[0].toUpperCase() + F.slice(1);
    const [MO, MI, li] = [mangle(O), mangle(I), mangle(lower(I))]; // as identifiers
    out.push(`/** One ${I} of one ${O}'s \`${F}\` changed by \`f\`: the ${lower(O)} whose row key is \`outerKey\`, its ${lower(I)} whose row key is \`key\` (the keys a row event inside a row carries). Everything else stays as it is. */\nexport function update${O}${Fc}(rows: ${MO}[], outerKey: string, key: string, f: (${li}: ${MI}) => ${MI}): ${MO}[] {\n  return rows.map((r, i) => (${lower(O)}RowKey(r, i) !== outerKey ? r : { ...r, ${F}: r.${F}.map((x, j) => (${lower(I)}RowKey(x, j) !== key ? x : f(x))) }));\n}\n\n`);
    out.push(`/** One ${I} removed from one ${O}'s \`${F}\`: the ${lower(O)} whose row key is \`outerKey\`, its ${lower(I)} whose row key is \`key\`. */\nexport function removeFrom${O}${Fc}(rows: ${MO}[], outerKey: string, key: string): ${MO}[] {\n  return rows.map((r, i) => (${lower(O)}RowKey(r, i) !== outerKey ? r : { ...r, ${F}: r.${F}.filter((x, j) => ${lower(I)}RowKey(x, j) !== key) }));\n}\n\n`);
  }
  return out.join("");
}

/** A key's value as the text a row key is. */
function keyString(app: App, t: Type, v: string): string {
  const base = t.k === "Named" ? (app.refined?.find((x) => x.name === t.name)?.base ?? "Text") : t.k;
  return base === "Text" || base === "Date" || base === "DateTime" ? v : `String(${v})`;
}

export function genTsSpec(app: App): string {
  const out: string[] = [];
  out.push(`// Generated from ${app.name}.intent.dsl — do not edit. The interface the app module must satisfy.
import type { Node, Wire } from "./ui.ts";
${hasClients(app) ? `import { conforms, fromWire as fromWireValue, type TypeDesc } from "./api.ts";\nimport type { Answer, CallDesc, CallOut } from "./calls.ts";\n` : hasStored(app) ? `import type { TypeDesc } from "./api.ts";\n` : ""}
`);
  if (app.platforms?.length) out.push(`${app.platforms.map((p) => `/** Platform ${p.name}: the installation's reviewed code, never a home-made version. */\nexport { ${p.functions.map((f) => f.name).join(", ")} } from "./platform/${p.name}.ts";\n`).join("")}\n`);
  out.push(tsDomain(app));
  out.push(tsDraws(app));
  if (hasData(app)) out.push(tsData(app));
  if (hasStored(app)) out.push(tsStoredFields(app));
  const evs = events(app);
  // A row inside a row: `outerKey` is the outer row's key, `key` the inner row's.
  const keysOf = (p?: string) => (p?.startsWith("keys") ? "; outerKey: string; key: string" : p?.startsWith("key") ? "; key: string" : "");
  const rest = (p?: string) => (p?.endsWith("-text") || p === "text" ? "; text: string" : p?.endsWith("-pick") || p === "pick" ? "; value: string" : "");
  const msgMembers = [...evs.map((e) => `{ tag: ${q(e.tag)}${keysOf(e.payload)}${e.payload?.endsWith("value") ? `; value: ${mangle(e.choice!)}` : rest(e.payload)} }`), ...tsAnswerMsgs(app)];
  if (hasScreens(app)) msgMembers.push(`{ tag: "ScreenOpened"; route: Route }`);
  // Stored fields and \`on start\`: the harness sends \`Started\` after it has put the stored fields back.
  if (startsAfterRestore(app)) msgMembers.push(`{ tag: "Started" }`);
  // A screen with nothing to click, type or choose: no message at all.
  const nestedDoc = nestedLists(app).length ? ` A row inside a row carries its outer row's key too (\`outerKey\`, then \`key\`): find the inner row with the generated \`update…\` / \`removeFrom…\` helpers above, never by hand.` : "";
  out.push(`/** Everything the user (or the clock) can do${hasClients(app) ? ", and the answers to calls" : ""}. Row events carry the row's key (the \`key\` you gave that row in \`view\`).${nestedDoc} Typed events carry the full new text of the field. */\nexport type Msg =${msgMembers.length ? `\n  | ${msgMembers.join("\n  | ")}` : " never"};\n\n`);
  out.push(`export type Button = { enabled: boolean };\nexport type LabeledButton = { label: string; enabled: boolean };\n/** A select whose options come from the model: the option texts in order, and the selected one (null: none is chosen). */\nexport type Pick = { options: string[]; selected: string | null };\n\n`);
  const aliases: string[] = [];
  const fieldType = (el: Element, list?: Element): string => {
    let t: string;
    switch (el.kind) {
      case "text":
      case "field": t = "string"; break;
      case "button": t = el.expr ? "LabeledButton" : "Button"; break;
      case "checkbox": t = "boolean"; break;
      case "progress": t = "number"; break;
      case "select": t = el.from ? "Pick" : mangle(selectChoice(app, el, list)); break;
      case "list": {
        // A list inside a row: its row type is named after both lists (`TasksItemsRow`).
        const row = `${list ? typeName(list.name) : ""}${typeName(el.name)}Row`;
        t = `${row}[]`;
        aliases.push(`export type ${row} = { key: string; ${rowFields(el.children, el)} };\n`);
        break;
      }
      case "section": t = `${typeName(el.name)}Section`; aliases.push(`export type ${typeName(el.name)}Section = { ${rowFields(el.children, list)} };\n`); break;
      default: t = "";
    }
    return el.visibleWhen ? `${t} | null` : t;
  };
  // An element whose tone depends on the state gets a field beside it: the tone whose condition holds first.
  const toneOf = (e: Element) => {
    const tf = toneField(e);
    return tf ? [`/** ${e.name}'s tone: ${e.tones!.map((t) => `${t.tone}${t.when ? ` when ${doc(t.when)}` : " otherwise"}`).join("; ")}${tf.withDefault ? "" : "; else null"} (the first that holds) */ ${tf.field}: ${tf.tones.map(q).join(" | ")}${tf.withDefault ? "" : " | null"}`] : [];
  };
  const rowFields = (els: Element[], list?: Element): string => els.filter((e) => e.kind !== "heading").flatMap((e) => [`${ident(e.name)}: ${fieldType(e, list)}`, ...toneOf(e)]).join("; ");
  if (hasScreens(app)) {
    const scs = app.screens!;
    const param = (p: { name: string; type: Type }) => `${p.name}: ${tsType(p.type)}`;
    out.push(`/** Where the app is: one variant per screen, with its path params. The harness keeps it (the address after \\\`#\\\`). */\nexport type Route =\n${scs.map((s) => `  | { screen: ${q(s.name)}${s.params.map((p) => `; ${param(p)}`).join("")} }`).join("\n")};\n\n`);
    out.push(`/** What \`view\` returns: the current screen, with one field per dynamic element on it. */\nexport type Screen =\n${scs.map((s) => `  | { screen: ${q(s.name)}; ${rowFields(app.screen.filter((e) => e.screen === s.name))} }`).join("\n")};\n\n`);
    // Addresses ↔ routes: the harness's, never the app's. An address that fits no screen is the first screen.
    const re = (path: string) => "^" + path.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{[a-z]\w*\}/gi, "([^/]+)") + "$";
    out.push(`/** The route an address shows (\\\`/tickets/3\\\`); an address that fits no screen shows the first. */\nexport function routeFromPath(path: string): Route {\n  let m: RegExpMatchArray | null;\n${scs
      .map((s) => {
        const holes = [...s.path.matchAll(/\{([a-z]\w*)\}/gi)].map((x) => x[1]);
        const vals = holes.map((h, i) => {
          const p = s.params.find((x) => x.name === h)!;
          return p.type.k === "Int" ? `${h}: Number(m[${i + 1}])` : `${h}: decodeURIComponent(m[${i + 1}])`;
        });
        const ints = holes.map((h, i) => (s.params.find((x) => x.name === h)!.type.k === "Int" ? `/^-?\\d+$/.test(m[${i + 1}])` : "")).filter(Boolean);
        return `  if ((m = path.match(new RegExp(${q(re(s.path))})))${ints.length ? ` && ${ints.join(" && ")}` : ""}) return { screen: ${q(s.name)}${vals.map((v) => `, ${v}`).join("")} };\n`;
      })
      .join("")}  return { screen: ${q(scs[0].name)}${scs[0].params.map((p) => `, ${p.name}: ${p.type.k === "Int" ? "0" : '""'}`).join("")} } as Route;\n}\n\n`);
    out.push(`/** The address of a route. */\nexport function pathOf(r: Route): string {\n  switch (r.screen) {\n${scs.map((s) => `    case ${q(s.name)}:\n      return ${"`" + s.path.split(/(\{[a-z]\w*\})/i).map((x) => (/^\{[a-z]\w*\}$/i.test(x) ? "${encodeURIComponent(String(r." + x.slice(1, -1) + "))}" : x.replace(/[\\`$]/g, (c) => "\\" + c))).join("") + "`"};\n`).join("")}  }\n}\n\n`);
  } else {
    const screen = rowFields(app.screen);
    out.push(`/** What \`view\` returns: one field per dynamic element on the screen. */\nexport type Screen = { ${screen} };\n\n`);
  }
  for (const a of aliases) out.push(a + "\n");

  const items = (els: Element[], acc: string, listEl?: Element): string[] =>
    els.map((el) => {
      if (el.kind === "heading") return `{ k: "heading", v: ${q(el.label ?? "")} }`;
      const v = `${acc}.${ident(el.name)}`;
      const tf = toneField(el);
      const n = tf ? `{ ...${node(el, v, listEl).replace(/ as Node$/, "")}, ...(${acc}.${tf.field} ? { tone: ${acc}.${tf.field} } : {}) } as Node` : node(el, v, listEl);
      if (el.visibleWhen) return `${v} === null ? null : ${n}`;
      return n;
    });
  const list = (xs: string[]) => (xs.length ? `[${xs.join(", ")}].filter((x): x is Node => x !== null)` : `([] as Node[])`);
  // What a host renders by, besides the element's kind (1.1): `as`, `tone`.
  const node = (el: Element, v: string, listEl?: Element): string => {
    const sem = semanticsOf(app, el);
    const plain = nodeOf(el, v, listEl);
    return sem.length && plain !== "null" ? `{ ...${plain.replace(/ as Node$/, "")}, ${sem.map(([k, x]) => `${k}: ${q(x)}`).join(", ")} } as Node` : plain;
  };
  const nodeOf = (el: Element, v: string, listEl?: Element): string => {
    switch (el.kind) {
      case "text": return `{ k: "text", n: ${q(el.name)}, v: ${v} } as Node`;
      case "field": return `{ k: "field", n: ${q(el.name)}, label: ${q(el.label ?? "")}, v: ${v} } as Node`;
      case "button": return `{ k: "button", n: ${q(el.name)}, label: ${el.expr ? `${v}.label` : q(el.label ?? "")}, enabled: ${v}.enabled } as Node`;
      case "checkbox": return `{ k: "checkbox", n: ${q(el.name)}, label: ${q(el.label ?? "")}, checked: ${v} } as Node`;
      case "progress": return `{ k: "progress", n: ${q(el.name)}, label: ${q(el.label ?? "")}, v: ${v} } as Node`;
      case "select":
        if (el.from) return `{ k: "select", n: ${q(el.name)}, label: ${q(el.label ?? "")}, options: [...${v}.options], v: ${v}.selected ?? "" } as Node`;
        return `{ k: "select", n: ${q(el.name)}, label: ${q(el.label ?? "")}, options: [...${lowerFirst(selectChoice(app, el, listEl))}Values], v: ${v} } as Node`;
      case "list": return `{ k: "list", n: ${q(el.name)}, rows: ${v}.map((r) => ({ key: r.key, c: ${list(items(el.children, "r", el))} })) } as Node`;
      case "section": return `{ k: "section", n: ${q(el.name)}, label: ${q(el.label ?? "")}, c: ${list(items(el.children, v, listEl))} } as Node`;
      default: return "null";
    }
  };
  if (hasScreens(app))
    out.push(`export function toNode(s: Screen): Node {\n  switch (s.screen) {\n${app.screens!.map((sc) => `    case ${q(sc.name)}:\n      return { k: "screen", title: ${q(app.name)}, c: ${list(items(app.screen.filter((e) => e.screen === sc.name), "s"))} };\n`).join("")}  }\n}\n\n`);
  else out.push(`export function toNode(s: Screen): Node {\n  return { k: "screen", title: ${q(app.name)}, c: ${list(items(app.screen, "s"))} };\n}\n\n`);

  const cases = evs.map((e) => {
    if (e.on === "tick") return "";
    // A row inside a row: the outer row's key is the first of the path of keys.
    const k = e.payload?.startsWith("keys") ? `, outerKey: w.keys?.[0] ?? "", key: w.key ?? ""` : e.payload?.startsWith("key") ? `, key: w.key ?? ""` : "";
    const p = e.payload?.replace(/^keys?-?/, "") ?? "";
    const body =
      p === "text" ? `{ tag: ${q(e.tag)}${k}, text: w.text ?? "" }` : p === "pick" ? `{ tag: ${q(e.tag)}${k}, value: w.value ?? "" }` : p === "value" ? `(${lowerFirst(e.choice!)}Values as string[]).includes(w.value ?? "") ? { tag: ${q(e.tag)}${k}, value: w.value as ${mangle(e.choice!)} } : null` : `{ tag: ${q(e.tag)}${k} }`;
    return `    case ${q(`${e.on} ${e.target}`)}:\n      return ${body};\n`;
  });
  out.push(`export function fromWire(w: Wire): Msg | null {\n${hasScreens(app) ? `  // The harness shows a screen (an address, a link, going back): \\\`on open\\\`.\n  if (w.on === "navigate") return { tag: "ScreenOpened", route: routeFromPath(w.target) };\n` : ""}  switch (\`\${w.on} \${w.target}\`) {\n${cases.join("")}  }\n${app.clockMs ? `  if (w.on === "tick") return { tag: "Tick" };\n` : ""}${hasClients(app) ? `  if (w.on === "answer" && w.answer) return fromAnswer(w.answer as Answer);\n  if (w.on === "event" && w.event) return fromEvent(w.event as { event: string; body: unknown });\n` : ""}  return null;\n}\n`);
  if (hasClients(app)) out.push(`\n${genTsCalls(app)}`);
  return out.join("");
}

export const TS_APP_SKELETON = `import type { Msg, Screen /* , … */ } from "./spec.ts";
import * as Fmt from "./fmt.ts";

export type Model = { /* … */ };

export function init(): Model { /* … */ }

export function update(msg: Msg, model: Model): Model {
  switch (event.tag) { /* … */ }
}

export function view(model: Model): Screen { /* … */ }
`;

export const TS_APP_SKELETON_CALLS = `import type { Call, Msg, Screen /* , … */ } from "./spec.ts";
import * as Fmt from "./fmt.ts";

export type Model = { /* … */ };

export function init(): { model: Model; calls: Call[] } { /* … */ }

export function update(msg: Msg, model: Model): { model: Model; calls: Call[] } {
  switch (msg.tag) { /* … */ }
}

export function view(model: Model): Screen { /* … */ }
`;

export const TS_APP_SKELETON_THROUGH = `
/** What the client layers need from the state (the params bound under \`through\`). */
export function through(model: Model): Through { /* … */ }
`;

/** Apps that draw: in the browser every event gets a fresh seed from Web Crypto. */
const DRAW_MAIN = `import { drawsFrom } from "./spec.ts";\nimport { freshSeed } from "./draw.ts";\n`;
/** Apps that draw, under test: the driver gives every event its seed and its steering. */
const DRAW_TEST = `import { drawsFrom } from "./spec.ts";\nimport { withPlan, type Source } from "./draw.ts";\n// The driver's draws for an event: its seed, and its steering (a \`steer random\` step, a random session).\nconst drawOf = (w: Wire): Source => (w as { draw?: Source }).draw ?? { seed: "0".repeat(64) };\n`;

/**
 * An app with stored fields and \`on start\`: the harness owns the order. \`init\` is the app from its
 * defaults; the stored fields are put back; then \`Started\` runs \`on start\`, which sees them. The
 * calls \`init\` returns (none, by the prompt) go out before those of \`on start\`.
 */
const tsStarted = (app: App, clock: string, draws: string, test = false) => {
  const c = usesClock(app) ? clock : "";
  const upd = `App.update({ tag: "Started" }, m${c ? `, ${c}` : ""}${usesDraws(app) ? `, ${draws}` : ""})`;
  return `${test ? "// The data right after a restart put the stored fields back, before \`on start\` ran (for the driver's check).\nlet restoredData: unknown;\n" : ""}// The app as it starts: from its defaults, with the stored fields put back, then \`on start\` (Started),
// so \`on start\` sees what the app remembered.${usesDraws(app) ? " It draws nothing (the checker refuses a draw there)." : ""}
const started = (saved: Stored | null | undefined) => {
${hasClients(app) ? `  const r = App.init(${c});
  const m = saved ? App.restore(saved, r.model) : r.model;
${test ? "  if (saved) restoredData = JSON.parse(JSON.stringify(App.data(m)));\n" : ""}  const s = ${upd};
  return { model: s.model, calls: [...r.calls, ...s.calls] };` : `  const fresh = App.init(${c});
  const m = saved ? App.restore(saved, fresh) : fresh;
${test ? "  if (saved) restoredData = JSON.parse(JSON.stringify(App.data(m)));\n" : ""}  return ${upd};`}
};
`;
};

/** Entry points of an app that makes calls: the browser performs them with fetch; tests hand them to the driver. */
function genTsEntriesCalls(app: App): { main: string; test: string } {
  const dw = usesDraws(app);
  const th = hasThrough(app);
  const c = usesClock(app);
  const st = hasStored(app);
  const sar = startsAfterRestore(app);
  const configOf = th ? `(App.through(current) as Record<string, Record<string, unknown>>)[alias]` : "undefined";
  const main = `import * as App from "./app.ts";
import { callEndpoints, callToJson, eventsByAlias, fromWire, toNode, type Call${st ? ", storedFields, storedDefaults, type Stored" : ""} } from "./spec.ts";
import { mount, STYLE, type Wire } from "./ui.ts";
import { ${hasThrough(app) ? "agreement, heldAnswer, rejectedAnswer, type Answer, " : ""}fetchCall, keyFor, listen, type CallOut, type Outgoing } from "./calls.ts";
import { ${hasThrough(app) ? "keep, " : ""}outbox } from "./outbox.ts";
import { apply } from "./through.ts";
${dw ? DRAW_MAIN : ""}${c ? clockImport(app) : ""}${st ? `import { load, save } from "./store.ts";\n\n// Stored state lives in this browser (localStorage), under the app's name.\nconst KEY = ${q(`intent:${app.name}`)};\n` : ""}
const style = document.createElement("style");
style.textContent = STYLE;
// A theme's skin (docs/design/look.md) replaces the default look.
if (!document.querySelector("link[data-intent-skin]")) document.head.append(style);
let dispatch: (w: Wire) => void = () => {};
let current: App.Model;
// Every call and event stream goes through its api's client layer, with the config from the current state.
const via = (alias: string, req: Outgoing) => apply(alias, req, ${configOf});
${hasThrough(app) ? "const configFor = (alias: string) => (App.through(current) as Record<string, Record<string, unknown>>)[alias];\n" : ""}// Calls are written to a durable outbox before they go out and cleared when answered: after a
// reload, a call that was never answered goes out again with the same idempotency key.
const box = outbox(${q(`intent:${app.name}:outbox`)});
const send = (call: CallOut, config: Record<string, unknown> | undefined) => fetchCall(callEndpoints, call, via, config).then((a) => { if (!a.unknown) box.done(call.key!); dispatch({ on: "answer", target: a.endpoint, answer: a }); });
${hasThrough(app) ? `// The agreement (through std.actions, calls.ts): a call no permission covers is held for approval.
// The held calls, what each permission let through and the rejections applied survive a reload.
const agreed = agreement(callEndpoints, keep(${q(`intent:${app.name}:agreement`)}));
const letGo = (call: CallOut) => { box.put(call as CallOut & { key: string }); send(call, configFor(call.endpoint.split(".")[0])); };
const perform = (calls: Call[]) => {
  for (const c of calls) {
    const call = { ...callToJson(c) }; call.key = keyFor(call);
    if (agreed.offer(call, configFor(call.endpoint.split(".")[0]), Date.now()) !== "hold") letGo(call);
    else answerLater(heldAnswer(call)); // the screen learns it waits for approval
  }
};
// After every update: a new rejection drops the calls held now; a permission lets held calls out.
const release = () => {
  const { send: out, dropped } = agreed.release(configFor, Date.now());
  out.forEach(letGo);
  dropped.forEach((c) => answerLater(rejectedAnswer(c)));
};
// Answers from the harness itself go after the current update, like any answer.
const answerLater = (a: Answer) => void Promise.resolve().then(() => dispatch({ on: "answer", target: a.endpoint, answer: a }));` : `const perform = (calls: Call[]) => {
  for (const c of calls) { const call = { ...callToJson(c) }; call.key = keyFor(call); box.put(call as CallOut & { key: string }); send(call, undefined); }
};
const release = () => {};`}
${sar ? tsStarted(app, "localClock()", "drawsFrom({ seed: freshSeed() })") : ""}let stream: { refresh: () => void } | undefined;
dispatch = mount(document.getElementById("app")!, {
  init: () => {
${sar ? "    const r = started(load(KEY, storedFields, storedDefaults) as Stored | null);\n" : `    const r = App.init(${c ? "localClock()" : ""});
${st ? "    const saved = load(KEY, storedFields, storedDefaults);\n    if (saved) r.model = App.restore(saved as Stored, r.model);\n" : ""}`}    current = r.model;
    for (const call of box.pending()) send(call, ${hasThrough(app) ? 'configFor(call.endpoint.split(".")[0])' : "undefined"});
    release();
    perform(r.calls);
    return r.model;
  },
  step: (w, m) => {
    const e = fromWire(w);
    if (!e) return m;
    const r = App.update(e, m${c ? ", localClock()" : ""}${dw ? ", drawsFrom({ seed: freshSeed() })" : ""});
${st ? "    save(KEY, App.data(r.model), storedFields);\n" : ""}    current = r.model;
    // Release first: a rejection in this update drops the calls held before it, not the ones it makes.
    release();
    perform(r.calls);
    stream?.refresh();
    return r.model;
  },
  render: (m) => toNode(App.view(m${c ? ", localClock()" : ""})),
  clockMs: ${app.clockMs ?? 0},
});
// Events from each api (Server-Sent Events at /events), for the events this app handles.
stream = listen(eventsByAlias, (e) => dispatch({ on: "event", target: e.event, event: e }), via${Object.keys(eventWireTypes(app)).length ? `, ${JSON.stringify(eventWireTypes(app))}` : ""});${c ? `\n// The screen reads the clock: show it again as time passes.\nsetInterval(() => dispatch({ on: "noop", target: "" }), 15000);` : ""}${app.sizes ? `\n// The host shows the app at another size: show it again.\nwindow.addEventListener("intentsize", () => dispatch({ on: "noop", target: "" }));` : ""}
`;
  const ja = jsonArgs(app);
  const test = `import * as App from "./app.ts";
import { callToJson, fromWire, toNode, type Call${sar ? ", type Stored" : ""} } from "./spec.ts";
import type { CallOut } from "./calls.ts";
import type { Wire } from "./ui.ts";
${ja.imports}${dw ? DRAW_TEST : ""}${c ? `import type { Clock } from "${app.sizes ? "./spec.ts" : "./clock.ts"}";\n` : ""}
${ja.decl}/** A call as data, with the config its client layer gets from the state after the step that made it. */
const out = (c: Call, current: App.Model): CallOut => {
  const j = ${ja.wrap("callToJson(c)")};
  const alias = j.endpoint.split(".")[0];
  return { ...j, config: ${configOf} } as CallOut;
};

export function start(${c ? "initial: Clock" : ""}) {
${c ? "  let clock = initial;\n" : ""}${sar ? tsStarted(app, "clock", `drawsFrom({ seed: "0".repeat(64) })`, true).replace(/^/gm, "  ").replace(/^  $/gm, "") : ""}  const first = ${sar ? "started(undefined)" : `App.init(${c ? "clock" : ""})`};
  let m = first.model;
  let pending: CallOut[] = first.calls.map((c) => out(c, m));
  return {
    observe: () => JSON.parse(JSON.stringify(toNode(App.view(m${c ? ", clock" : ""})))),
${hasData(app) ? "    /** The app's data, for the checks in `always` and to keep what is stored. */\n    data: () => JSON.parse(JSON.stringify(App.data(m))),\n" : ""}${sar ? "    /** The data right after the last restart put the stored fields back, before `on start` ran. */\n    restored: () => restoredData,\n" : ""}    /** What the client layers get from the current state, per api. */
    through: () => ${hasThrough(app) ? "JSON.parse(JSON.stringify(App.through(m)))" : "({})"},
    /** The calls made since the last time this was asked, in order. */
    calls() {
      const made = pending;
      pending = [];
      return JSON.parse(JSON.stringify(made));
    },
    send(w: Wire) {
${c ? "      if (w.clock) clock = w.clock as Clock;\n" : ""}${st ? `      // The app starts again with what the driver saved (the stored fields of its data); its first calls go out again.
      if (w.on === "restart") {
${sar ? `        const again = started(JSON.parse(JSON.stringify((w as { saved?: unknown }).saved ?? null)));
        m = again.model;` : `        const again = App.init(${c ? "clock" : ""});
        m = App.restore(JSON.parse(JSON.stringify((w as { saved?: unknown }).saved)), again.model);`}
        pending.push(...again.calls.map((c) => out(c, m)));
        return;
      }
` : ""}      const e = fromWire(w);
      if (!e) return;
      const r = ${dw ? `withPlan(drawOf(w), (src, first) => App.update(e, first ? structuredClone(m) : m${c ? ", clock" : ""}, drawsFrom(src)))` : `App.update(e, m${c ? ", clock" : ""})`};
      m = r.model;
      pending.push(...r.calls.map((c) => out(c, m)));
    },
  };
}
`;
  return { main, test };
}

/** The entries; for an app with several screens, with the hooks that keep the address and the screen together. */
export function genTsEntries(app: App): { main: string; test: string } {
  const e = genTsEntriesFor(app);
  if (!hasScreens(app)) return e;
  const one = (text: string, from: string, to: string) => {
    if (text.split(from).length !== 2) throw new Error(`screens: the entry has no single \`${from}\``);
    return text.replace(from, to);
  };
  let main = one(e.main, 'import * as App from "./app.ts";', 'import * as App from "./app-nav.ts";');
  main = main.includes("let dispatch: (w: Wire) => void") ? main : one(main, "mount(document.getElementById", "const dispatch = mount(document.getElementById").replace("const dispatch = const dispatch = ", "const dispatch = ");
  main = one(main, "  render: (m) => ", "  render: (m) => show(m) && ");
  main += `
// Screens: the address after # is where the app is. A new address (a link, typing it, the back
// button) shows that screen; an app that says \\\`go to\\\` or \\\`go back\\\` changes the address.
let shown: object | undefined;
function show(m: App.Model): true {
  if (m.go && m !== shown) {
    shown = m;
    if (m.go === "back") history.back();
    else location.hash = m.go;
  }
  return true;
}
const address = () => decodeURI(location.hash.slice(1)) || "/";
window.addEventListener("hashchange", () => dispatch({ on: "navigate", target: address() }));
dispatch({ on: "navigate", target: address() });
`;
  let test = one(e.test, 'import * as App from "./app.ts";', 'import * as App from "./app-nav.ts";');
  test = one(test, "    send(w: Wire) {", "    /** The address the app asked for since last asked (\\\`go to\\\`), \\\"back\\\", or null: the driver keeps the history. */\n    nav() {\n      const g = m.go ?? null;\n      m = App.settled(m);\n      return g;\n    },\n    send(w: Wire) {");
  return { main, test };
}

function genTsEntriesFor(app: App): { main: string; test: string } {
  if (hasClients(app)) return genTsEntriesCalls(app);
  const dw = usesDraws(app);
  const c = usesClock(app);
  const st = hasStored(app);
  const sar = startsAfterRestore(app);
  const main = `import * as App from "./app.ts";
import { fromWire, toNode${st ? ", storedFields, storedDefaults, type Stored" : ""} } from "./spec.ts";
import { mount, STYLE } from "./ui.ts";
${dw ? DRAW_MAIN : ""}${c ? clockImport(app) : ""}${st ? `import { load, save } from "./store.ts";\n\n// Stored state lives in this browser (localStorage), under the app's name.\nconst KEY = ${q(`intent:${app.name}`)};\n` : ""}
const style = document.createElement("style");
style.textContent = STYLE;
// A theme's skin (docs/design/look.md) replaces the default look.
if (!document.querySelector("link[data-intent-skin]")) document.head.append(style);
${sar ? tsStarted(app, "localClock()", "drawsFrom({ seed: freshSeed() })") : ""}${c ? "const dispatch = " : ""}mount(document.getElementById("app")!, {
  init: () => ${sar ? "started(load(KEY, storedFields, storedDefaults) as Stored | null)" : st ? `{
    const m = App.init(${c ? "localClock()" : ""});
    const saved = load(KEY, storedFields, storedDefaults);
    return saved ? App.restore(saved as Stored, m) : m;
  }` : `App.init(${c ? "localClock()" : ""})`},
  step: (w, m) => {
    const e = fromWire(w);
    ${st ? `const next = e ? App.update(e, m${c ? ", localClock()" : ""}${dw ? ", drawsFrom({ seed: freshSeed() })" : ""}) : m;
    save(KEY, App.data(next), storedFields);
    return next;` : `return e ? App.update(e, m${c ? ", localClock()" : ""}${dw ? ", drawsFrom({ seed: freshSeed() })" : ""}) : m;`}
  },
  render: (m) => toNode(App.view(m${c ? ", localClock()" : ""})),
  clockMs: ${app.clockMs ?? 0},
});${c ? `\n// The screen reads the clock: show it again as time passes.\nsetInterval(() => dispatch({ on: "noop", target: "" }), 15000);` : ""}${app.sizes ? `\n// The host shows the app at another size: show it again.\nwindow.addEventListener("intentsize", () => dispatch({ on: "noop", target: "" }));` : ""}
`;
  const test = `import * as App from "./app.ts";
import { fromWire, toNode${sar ? ", type Stored" : ""} } from "./spec.ts";
import type { Wire } from "./ui.ts";
${dw ? DRAW_TEST : ""}${c ? `import type { Clock } from "${app.sizes ? "./spec.ts" : "./clock.ts"}";\n` : ""}
/** The app under test. ${c ? "The driver owns the clock: it comes with every wire event." : ""} */
export function start(${c ? "initial: Clock" : ""}) {
${c ? "  let clock = initial;\n" : ""}${sar ? tsStarted(app, "clock", `drawsFrom({ seed: "0".repeat(64) })`, true).replace(/^/gm, "  ").replace(/^  $/gm, "") : ""}  let m = ${sar ? "started(undefined)" : `App.init(${c ? "clock" : ""})`};
  return {
    observe: () => JSON.parse(JSON.stringify(toNode(App.view(m${c ? ", clock" : ""})))),
${hasData(app) ? "    /** The app's data, for the checks in `always` and to keep what is stored. */\n    data: () => JSON.parse(JSON.stringify(App.data(m))),\n" : ""}${sar ? "    /** The data right after the last restart put the stored fields back, before `on start` ran. */\n    restored: () => restoredData,\n" : ""}    send(w: Wire) {
${c ? "      if (w.clock) clock = w.clock as Clock;\n" : ""}${st ? `      // The app starts again with what the driver saved (the stored fields of its data).
      if (w.on === "restart") {
        m = ${sar ? "started(JSON.parse(JSON.stringify((w as { saved?: unknown }).saved ?? null)))" : `App.restore(JSON.parse(JSON.stringify((w as { saved?: unknown }).saved)), App.init(${c ? "clock" : ""}))`};
        return;
      }
` : ""}      const e = fromWire(w);
      if (e) m = ${dw ? `withPlan(drawOf(w), (src, first) => App.update(e, first ? structuredClone(m) : m${c ? ", clock" : ""}, drawsFrom(src)))` : `App.update(e, m${c ? ", clock" : ""})`};
    },
  };
}
`;
  return { main, test };
}

/**
 * The host entry (\`screen.mjs\`, docs/STABILITY.md §5, docs/design/screen-host.md): the same core the
 * example driver runs (screen-core.ts, the test entry without its guards), for a host that runs the app
 * itself, with no globals. The host gives the clock, the size, the saved data and a seed; it takes the
 * screen, the calls and the data to keep; it performs the calls and sends their answers and events back.
 */
/** What a screen build is, for its host (`meta` of screen.mjs): the same on every target. */
export function screenMeta(app: App) {
  const c = usesClock(app);
  const dw = usesDraws(app);
  return {
    contract: "intent.screen/1",
    name: app.name,
    clock: c ? { tickMs: app.clockMs ?? 0 } : null,
    sizes: app.sizes ?? null,
    stored: app.state.filter((f) => f.stored).map((f) => f.name),
    draws: dw,
    screens: hasScreens(app) ? app.screens!.map((x) => ({ name: x.name, path: x.path })) : null,
    uses: (app.clients ?? []).map((u) => ({ alias: u.alias, contract: u.contract.name, endpoints: (u.contract.endpoints ?? []).map((e) => e.name).filter((n) => !u.only || u.only.includes(n)), events: (u.contract.events ?? []).map((e) => e.name).filter((n) => !u.only || u.only.includes(n)) })),
  };
}

/** The start of a host entry (screen.mjs, job-host.mjs): the clock and seed it needs, the core, and
 *  what the host kept put back before \`on start\` runs. */
function hostStart(app: App): string {
  const c = usesClock(app);
  const st = hasStored(app);
  const dw = usesDraws(app);
  return `${c ? `  if (!o.clock) throw new Error("${app.name}: start needs { clock } (this app reads the clock)");
  let clock: Record<string, unknown> = { ...o.clock${app.sizes ? `, size: meta.sizes!.find((x) => x.toLowerCase() === (o.size ?? "").toLowerCase()) ?? meta.sizes![0]` : ""} };
` : ""}${dw ? `  if (!isSeed(o.seed)) throw new Error("${app.name}: start needs { seed }: 64 hex digits from the host's CSPRNG (this app draws random values)");
  const base = runBase(o.seed);
  let n = 0;
` : ""}  const s = core(${c ? "clock as never" : ""}) as ReturnType<typeof core> & Partial<{ calls(): unknown[]; data(): Record<string, unknown>; nav(): string | null; through(): unknown }>;
${st ? `  if (o.saved) {
    // Start from what was kept: the app from its defaults, the stored fields put back, then \`on start\`.
    s.calls?.(); // the start without the saved data made nothing anyone saw
    const { data } = migrate(o.saved, storedFields);
    s.send({ on: "restart", target: "", saved: data${c ? ", clock" : ""} } as Wire);
  }
` : ""}`;
}

export function genTsScreenEntry(app: App): string {
  const c = usesClock(app);
  const st = hasStored(app);
  const dw = usesDraws(app);
  const meta = screenMeta(app);
  return `// The host entry of ${app.name} (contract intent.screen/1): pure, no globals. Generated; do not edit.
import { start as core } from "./screen-core.ts";
${st ? `import { storedFields } from "./spec.ts";
import { migrate } from "./api.ts";
` : ""}${dw ? `import { eventSeed, isSeed, runBase } from "./draw.ts";
` : ""}import type { Node, Wire } from "./ui.ts";

/** What this app is, for its host: read it instead of guessing. */
export const meta = ${JSON.stringify(meta, null, 2)} as const;

export type Clock = { now: string; today: string };
export interface Options {
  /** The time the app starts at: \`{ now: "2026-09-24T09:00", today: "2026-09-24" }\` (local time, to the minute).${c ? " Required." : " Unused: this app reads no clock."} */
  clock?: Clock;
  /** The size the host shows the app at, one of meta.sizes (default: the first). */
  size?: string;
  /** What the host kept from \`stored()\` last time; migrated to this version's types. */
  saved?: Record<string, unknown> | null;
  /** 64 hex digits from the host's CSPRNG.${dw ? " Required: this app draws random values, each event from a seed derived from this one." : " Unused: this app draws nothing."} */
  seed?: string;
}

export function start(o: Options = {}) {
${hostStart(app)}  return {
    /** The screen now, as a tree of nodes (data-el names, rows with their keys). */
    observe: (): Node => s.observe(),
    /** An event: a user's (click, input, toggle, choose, navigate), an answer to a call, an event of an api, a tick, or the host's (size, clock). */
    send(w: Wire & { size?: string }) {
${c ? `      if (w.clock) clock = { ...clock, ...(w.clock as object) };
${app.sizes ? `      if (w.on === "size") clock = { ...clock, size: meta.sizes!.find((x) => x.toLowerCase() === String(w.value ?? w.target).toLowerCase()) ?? clock.size };
` : ""}` : ""}      s.send({ ...w${c ? ", clock" : ""}${dw ? ", ...((w as { draw?: unknown }).draw ? {} : { draw: { seed: eventSeed(base, n++) } })" : ""} } as Wire);
    },
    /** The calls the app made since last asked, in order: the host performs them (keys, retries, layers) and sends each answer back. */
    calls: (): { endpoint: string; args: Record<string, unknown>; config?: unknown; undo?: boolean; of?: unknown }[] => (s.calls ? (s.calls() as never) : []),
    /** What the host keeps for the next start (only the stored fields). */
    stored: (): Record<string, unknown> => ${st ? "Object.fromEntries(Object.keys(storedFields).map((f) => [f, s.data!()[f]]))" : "({})"},
    /** The address the app asked for since last asked (\`go to\`), "back", or null. */
    nav: (): string | null => (s.nav ? s.nav() : null),
    /** What the client layers get from the state, per api (\`through\` in \`uses\`). */
    through: (): unknown => (s.through ? s.through() : {}),
  };
}

export default { meta, start };
`;
}

/** What a job build is, for its host (`meta` of job-host.mjs): a screen's meta without sizes and screens. */
export function jobMeta(app: App) {
  const { sizes: _sizes, screens: _screens, ...rest } = screenMeta(app);
  return { ...rest, contract: "intent.job/1" };
}

/**
 * The host entry of a job (\`job-host.mjs\`, contract intent.job/1, docs/design/screen-host.md "Jobs"):
 * the screen host entry's core and start, with the host's transport passed in instead of read from
 * \`globalThis.__intentTransport\`, and the stored fields handed back (\`stored()\`) instead of kept in
 * localStorage. \`run\` performs each call through the transport (after the client layers) and feeds the
 * answer back, in call order, until no call is left; it touches no global (no timers either).
 */
export function genTsJobHostEntry(app: App): string {
  const c = usesClock(app);
  const st = hasStored(app);
  const dw = usesDraws(app);
  const calls = clientEndpoints(app).length > 0 || undoables(app).length > 0;
  const meta = jobMeta(app);
  return `// The host entry of the job ${app.name} (contract intent.job/1): pure, no globals. Generated; do not edit.
import { start as core } from "./screen-core.ts";
${st ? `import { storedFields } from "./spec.ts";
import { migrate } from "./api.ts";
` : ""}${dw ? `import { eventSeed, isSeed, runBase } from "./draw.ts";
` : ""}${calls ? `import { callEndpoints } from "./spec.ts";
import { outgoing, type Answer, type CallOut, type Transport } from "./calls.ts";
import { apply } from "./through.ts";
` : ""}import type { Wire } from "./ui.ts";

/** What this job is, for its host: read it instead of guessing. */
export const meta = ${JSON.stringify(meta, null, 2)} as const;

export type Clock = { now: string; today: string };
export interface Options {
  /** How the job's calls go out: the same shape as \`globalThis.__intentTransport\` (only \`send\` is used).${calls ? " Required: this job calls an api." : " Unused: this job calls nothing."} */
  transport?: ${calls ? "Transport" : "unknown"};
  /** The time the job starts at: \`{ now: "2026-09-24T09:00", today: "2026-09-24" }\` (local time, to the minute).${c ? " Required." : " Unused: this job reads no clock."} */
  clock?: Clock;
  /** What the host kept from \`stored()\` last time; migrated to this version's types. */
  saved?: Record<string, unknown> | null;
  /** 64 hex digits from the host's CSPRNG.${dw ? " Required: this job draws random values, each event from a seed derived from this one." : " Unused: this job draws nothing."} */
  seed?: string;
}

/** What \`run\` hands the job: an api's event, a tick of the clock, a new clock; or nothing, to let it settle. */
export interface Input {
  event?: { event: string; body: unknown };
  tick?: boolean;
  clock?: Clock;
}

export function start(o: Options = {}) {
${calls ? `  const transport = o.transport;
  if (!transport || typeof transport.send !== "function") throw new Error("${app.name}: start needs { transport } with send(req) (this job calls an api)");
` : ""}${hostStart(app)}  const step = (w: Wire) => s.send({ ...w${c ? ", clock" : ""}${dw ? ", draw: { seed: eventSeed(base, n++) }" : ""} } as Wire);
${calls ? `  // One call through the host's transport: once, as HTTP after its api's client layer. The host owns
  // keys, retries, the outbox and approval; a transport that throws is an answer with status 0.
  const perform = async (call: CallOut): Promise<Answer> => {
    try {
      const alias = call.endpoint.split(".")[0];
      const req = outgoing(callEndpoints, call, (a, r) => apply(a, r, call.config));
      const r = await transport.send({ ...req, alias, endpoint: call.endpoint, ...(call.undo ? { undo: true, of: call.of } : {}) });
      return { endpoint: call.endpoint, status: r.status, body: r.body, ...(r.error !== undefined ? { error: r.error } : {}) };
    } catch (e) {
      return { endpoint: call.endpoint, status: 0, error: \`no answer: \${(e as Error).message}\` };
    }
  };
` : ""}  // Settled: every call made, and every call its answer made, has been answered.
  const settle = async () => {
${calls ? `    for (let made = (s.calls ? s.calls() : []) as CallOut[]; made.length; made = (s.calls ? s.calls() : []) as CallOut[]) {
      const answers = await Promise.all(made.map(perform));
      for (const a of answers) step({ on: "answer", target: a.endpoint, answer: a } as Wire);
    }
` : `    s.calls?.();
`}  };
  return {
    /** Hand the job an event, a tick or a new clock (or nothing); resolves with its data once every call is answered. */
    async run(i: Input = {}): Promise<Record<string, unknown>> {
${c ? `      if (i.clock) clock = { ...clock, ...i.clock };
` : ""}      if (i.event) step({ on: "event", target: i.event.event, event: i.event } as Wire);
      if (i.tick) step({ on: "tick", target: "" } as Wire);
      await settle();
      return s.data ? s.data() : {};
    },
    /** What the host keeps for the next start (only the stored fields). */
    stored: (): Record<string, unknown> => ${st ? "Object.fromEntries(Object.keys(storedFields).map((f) => [f, s.data!()[f]]))" : "({})"},
  };
}

export default { meta, start };
`;
}

// ---------------------------------------------------------------- scaffold a build directory

// ---------------------------------------------------------------- TypeScript

/**
 * A job's entry (`profile job`): the browser entry without its page. The same init, updates, calls,
 * agreement and event streams, driven by `headless` instead of `mount`; the host imports it and calls
 * `run({ event })` (docs/design/profiles.md).
 */
function jobEntry(app: App, main: string): string {
  const swap = (s: string, from: string, to: string) => {
    if (!s.includes(from)) throw new Error(`job entry: the browser entry changed; cannot find ${JSON.stringify(from.slice(0, 40))}`);
    return s.replace(from, to);
  };
  const data = hasData(app) ? "(m) => App.data(m)" : "(m) => m";
  let s = main.replace(/const style = document\.createElement\("style"\);\nstyle\.textContent = STYLE;\n\/\/ A theme's skin \(docs\/design\/look\.md\) replaces the default look\.\nif \(!document\.querySelector\("link\[data-intent-skin\]"\)\) document\.head\.append\(style\);\n/, "");
  s = s.replace(/import \{ mount, STYLE(, type Wire)? \} from "\.\/ui\.ts";/, (_all, w) => `${w ? 'import type { Wire } from "./ui.ts";\n' : ""}import { headless } from "./headless.ts";`);
  const wired = eventWireTypes(app);
  const read = Object.keys(wired).length ? `\n  read: (e: { event: string; body: unknown }) => ({ ...e, body: fromWireValue(e.body, (${JSON.stringify(wired)} as Record<string, TypeDesc>)[e.event]) }),` : "";
  if (read) s = `import { fromWire as fromWireValue, type TypeDesc } from "./api.ts";\n${s}`;
  s = hasClients(app)
    ? swap(s, 'dispatch = mount(document.getElementById("app")!, {', `const running = headless({\n  data: ${data},${read}`)
    : swap(s, `${usesClock(app) ? "const dispatch = " : ""}mount(document.getElementById("app")!, {`, `const running = headless({\n  data: ${data},`);
  s = swap(s, `  clockMs: ${app.clockMs ?? 0},\n});\n`, `  clockMs: ${app.clockMs ?? 0},\n});\n${hasClients(app) ? "dispatch = running.dispatch;\n" : usesClock(app) ? "const dispatch = running.dispatch;\n" : ""}`);
  return `// The job's entry for its host (profile job): no page; \`run({ event })\` hands it an event and resolves\n// with its data once every call has been answered. Calls go through the host's transport when set.\n${s}\nexport default running.job;\n`;
}

/** The clock import of a browser entry; with `sizes`, the clock also says the size the host shows the app at. */
const clockImport = (app: App) =>
  app.sizes
    ? `import { hostSize, localClock as clockOnly } from "./clock.ts";\n// The clock, with the size the host shows the app at (sizes in the spec).\nimport type { Size } from "./spec.ts";\nconst localClock = () => ({ ...clockOnly(), size: hostSize(${JSON.stringify(app.sizes)}) as Size });\n`
    : `import { localClock } from "./clock.ts";\n`;

export function genTsCalls(app: App): string {
  const eps = clientEndpoints(app);
  const out: string[] = [];
  const undos = undoables(app);
  out.push(`/** A request to an API, made by returning it from init or update. It is answered later by an \`…Answered\` message.${undos.length ? " An \\`undo\\` takes an effect back (\\`undo @pay.charge\\`): give the answer the original call got (and its args); the harness calls the endpoint the contract names in \\`undone by\\`, answered as that endpoint's \\`…Answered\\`." : ""} */\nexport type Call =\n${[...eps.map((c) => `  | { call: ${q(c.name)}${c.ep.params.length ? `; args: { ${c.ep.params.map((p) => `${p.name}: ${tsType(p.type)}`).join("; ")} }` : ""} }`), ...undos.map((u) => `  | { undo: ${q(u.of.name)}; answer: ${tsType(u.answer)}${u.usesArgs ? `; args: { ${u.of.ep.params.map((p) => `${p.name}: ${tsType(p.type)}`).join("; ")} }` : ""} }`)].join("\n") || "  never"};\n\n`);
  for (const c of eps) {
    const variants = (c.ep.answers ?? []).map((a) => `{ status: ${a.status}; body: ${a.type ? tsType(a.type) : "null"} }`);
    const unknown = [...(c.ep.effect ? [`{ status: "unknown"; error: string }`] : []), ...(gated(app, c) ? [`{ status: "held" }`, `{ status: "rejected" }`] : [])];
    out.push(`/** What ${c.ep.method} ${doc(c.ep.path)} answers, per status (the contract). Status 0: no answer the contract allows (network down, or a body of the wrong shape).${c.ep.effect ? ' "unknown": still no answer after the last attempt, so it may or may not have happened (effect external): do not offer to do it again as if it failed.' : ""}${gated(app, c) ? ' "held": the call waits for approval (it has not gone out); its real answer follows once approved, or "rejected".' : ""} */\nexport type ${c.tag}Answer = ${[...variants, "{ status: 0; error: string }", ...unknown].join(" | ")};\n`);
  }
  out.push(`\n/** Endpoints as data, for sending calls. */\nexport const callEndpoints: CallDesc[] = ${JSON.stringify(callDescs(app))};\n\n`);
  out.push(`/** The contract's answers per endpoint (status → body type): an answer that does not fit arrives as status 0. */\nexport const callAnswers: Record<string, Record<number, TypeDesc | null>> = {\n${eps.map((c) => `  ${q(c.name)}: { ${(c.ep.answers ?? []).map((a) => `${a.status}: ${a.type ? typeDesc(app, a.type) : "null"}`).join(", ")} },`).join("\n")}\n};\n\n`);
  const th = throughs(app);
  if (th.length) out.push(`/** What the client layers need from the app's state, per api (through, under uses): through(model) in the app module computes it. */\nexport type Through = { ${th.map((t) => `${t.alias}: { ${t.state.map((x) => `${x.param}: ${tsType(x.type)} /* state ${x.field} */`).join("; ")} }`).join("; ")} };\n\n`);
  const undoCases = undos.map((u) => `    case ${q(u.of.name)}:\n      return { endpoint: ${q(`${u.of.alias}.${u.by.name}`)}, args: { ${u.args.map((a) => `${a.name}: ${a.from === "answer" ? ["c.answer", ...a.path].join(".") : `(c as { args: Record<string, unknown> }).args.${a.path[0]}`}`).join(", ")} }, undo: true, of: { endpoint: ${q(u.of.name)}, answer: c.answer } };\n`);
  if (!eps.length && !undos.length) out.push(`/** This app only hears events: it calls nothing. */\nexport function callToJson(c: Call): CallOut {\n  return c;\n}\n\n`);
  else out.push(`export function callToJson(c: Call): CallOut {\n${undos.length ? `  // An undo is the call the contract names in \\\`undone by\\\`, with its args from the original answer.\n  if ("undo" in c)\n    switch (c.undo) {\n${undoCases.join("")}    }\n` : ""}  return { endpoint: ${undos.length ? "(c as { call: string }).call" : "c.call"}, args: ("args" in c ? c.args : {}) as Record<string, unknown> };\n}\n\n`);
  out.push(`const ANSWERED: Record<string, string> = { ${eps.map((c) => `${q(c.name)}: ${q(c.tag + "Answered")}`).join(", ")} };\n\n`);
  const evs = clientEvents(app);
  out.push(`/** The events this app handles, and their payload types: an event whose payload does not fit is dropped. */\nconst EVENTS: Record<string, { tag: string; type: TypeDesc }> = { ${evs.map((e) => `${q(e.name)}: { tag: ${q(e.tag)}, type: ${typeDesc(app, e.type)} }`).join(", ")} };\n\n`);
  out.push(`/** Per alias, the events of its api this app handles. */\nexport const eventsByAlias: Record<string, string[]> = ${JSON.stringify(eventsByAlias(app))};\n\n`);
  out.push(`export function fromEvent(e: { event: string; body: unknown }): Msg | null {\n  const d = EVENTS[e.event];\n  if (!d || conforms({ 200: d.type }, { status: 200, body: e.body })) return null;\n  return { tag: d.tag, body: fromWireValue(e.body, d.type) } as unknown as Msg;\n}\n\n`);
  out.push(`export function fromAnswer(a: Answer): Msg | null {\n  const tag = ANSWERED[a.endpoint];\n  if (!tag) return null;\n${clientEndpoints(app).some((c) => gated(app, c)) ? '  if (a.held) return { tag, answer: { status: "held" } } as unknown as Msg;\n  if (a.rejected) return { tag, answer: { status: "rejected" } } as unknown as Msg;\n' : ""}  if (a.unknown && callEndpoints.some((e) => e.name === a.endpoint && e.external)) return { tag, answer: { status: "unknown", error: a.error ?? "no answer" } } as unknown as Msg;\n  if (a.status === 0 || a.error !== undefined) return { tag, answer: { status: 0, error: a.error ?? "no answer" } } as unknown as Msg;\n  const body = a.body === undefined ? null : a.body;\n  const problem = conforms(callAnswers[a.endpoint], { status: a.status, body });\n  // One wording on every target (Elm says the same): a status the contract does not declare, or a body that does not fit it.
  const said = problem && !/^answered \\d+, which /.test(problem) ? \`answered \${a.status}, but the body does not fit the contract\` : problem;
  return { tag, answer: said ? { status: 0, error: \`\${a.endpoint} \${said}\` } : { status: a.status, body: fromWireValue(body, callAnswers[a.endpoint]?.[a.status]) } } as unknown as Msg;\n}\n`);
  return out.join("");
}

export const tsAnswerMsgs = (app: App) => [
  ...clientEndpoints(app).map((c) => `{ tag: ${q(c.tag + "Answered")}; answer: ${c.tag}Answer }`),
  ...clientEvents(app).map((e) => `{ tag: ${q(e.tag)}; body: ${tsType(e.type)} }`),
];

/**
 * Apps with several screens: the module the entries use instead of app.ts. The harness keeps where
 * the app is (the route) and turns the app's \`go\` into an address; the app itself only says where to go.
 */
export function genTsNav(app: App): string {
  const calls = hasClients(app);
  const c = usesClock(app);
  const clk = c ? ", clock" : "";
  const clkParam = c ? ", clock: Clock" : "";
  const dw = usesDraws(app);
  return `// Generated from ${app.name}.intent.dsl — do not edit. The screens around the app module: the route is
// the harness's (the address after #); the app says where to go (\\\`go\\\`), the harness goes there.
import * as Inner from "./app.ts";
import { pathOf, routeFromPath, type Msg, type Route${calls ? ", type Call" : ""}${c ? ", type Clock" : ""}${dw ? ", type Draws" : ""} } from "./spec.ts";

/** The app's model, where it is, and the address to show next (after \\\`go to\\\` or \\\`go back\\\`). */
export type Model = { inner: Inner.Model; route: Route; go?: string };

const start = routeFromPath("/");

export function init(${c ? "clock: Clock" : ""})${calls ? ": { model: Model; calls: Call[] }" : ": Model"} {
  const r = Inner.init(${c ? "clock" : ""});
  return ${calls ? "{ model: { inner: r.model, route: start }, calls: r.calls }" : "{ inner: r, route: start }"};
}

export function update(msg: Msg, m: Model${clkParam}${dw ? ", draws: Draws" : ""})${calls ? ": { model: Model; calls: Call[] }" : ": Model"} {
  const route = msg.tag === "ScreenOpened" ? msg.route : m.route;
  const r = Inner.update(msg, m.inner, route${clk}${dw ? ", draws" : ""});
  const go = r.go === undefined ? undefined : r.go === "back" ? "back" : pathOf(r.go);
  return ${calls ? "{ model: { inner: r.model, route, go }, calls: r.calls }" : "{ inner: r.model, route, go }"};
}

export function view(m: Model${clkParam}) {
  return Inner.view(m.inner, m.route${clk});
}

/** The model with its next address taken (the entry shows it). */
export const settled = (m: Model): Model => ({ ...m, go: undefined });
${hasData(app) ? "\nexport const data = (m: Model) => Inner.data(m.inner);\n" : ""}${hasStored(app) ? "export const restore = (saved: Parameters<typeof Inner.restore>[0], m: Model): Model => ({ ...m, inner: Inner.restore(saved, m.inner) });\n" : ""}${hasThrough(app) ? "export const through = (m: Model) => Inner.through(m.inner);\n" : ""}`;
}

/** The build directory of a TypeScript app: the runtime, the generated interface and the entries. */
export function scaffoldTs(app: App, dir: string, layerDirs: Record<string, string> = {}): { appFile: string; specSource: string } {
  mkdirSync(dir, { recursive: true });
  copyFileSync(join(ROOT, "runtime/ts/ui.ts"), join(dir, "ui.ts"));
  copyFocusRuntime(dir);
  copyFileSync(join(ROOT, "runtime/ts/fmt.ts"), join(dir, "fmt.ts"));
  if (usesClock(app)) copyFileSync(join(ROOT, "runtime/ts/clock.ts"), join(dir, "clock.ts"));
  copyDrawRuntime(app, dir);
  if (hasStored(app)) for (const f of ["store.ts", "api.ts"]) copyFileSync(join(ROOT, "runtime/ts", f), join(dir, f));
  if (hasClients(app)) {
    copyFileSync(join(ROOT, "runtime/ts/api.ts"), join(dir, "api.ts"));
    copyCallsRuntime(dir);
    writeThrough(app, dir, layerDirs);
  }
  // Platform functions: the installation's reviewed code, copied in and re-exported by spec.ts.
  if (app.platforms?.length) {
    mkdirSync(join(dir, "platform"), { recursive: true });
    for (const p of app.platforms) copyFileSync(join(ROOT, "runtime/ts/platform", `${p.name}.ts`), join(dir, "platform", `${p.name}.ts`));
  }
  const spec = genTsSpec(app);
  writeFileSync(join(dir, "spec.ts"), spec);
  if (hasScreens(app)) writeFileSync(join(dir, "app-nav.ts"), genTsNav(app));
  const { main, test } = genTsEntries(app);
  writeFileSync(join(dir, "main.ts"), main);
  // Tests: the app's own randomness throws (runtime/ts/norandom.ts, imported before the app module).
  copyFileSync(join(ROOT, "runtime/ts/norandom.ts"), join(dir, "norandom.ts"));
  // The core both entries share: the example driver's test entry (with the guards) and the host's screen entry.
  writeFileSync(join(dir, "screen-core.ts"), test);
  writeFileSync(join(dir, "test-entry.ts"), `import "./norandom.ts";\nexport * from "./screen-core.ts";\n`);
  if (app.profile !== "job") writeFileSync(join(dir, "screen-entry.ts"), genTsScreenEntry(app));
  if (app.profile === "job") {
    copyFileSync(join(ROOT, "runtime/ts/headless.ts"), join(dir, "headless.ts"));
    writeFileSync(join(dir, "job.ts"), jobEntry(app, main));
    // The host entry that takes everything from its host (transport, saved state): job-host.mjs.
    writeFileSync(join(dir, "job-host.ts"), genTsJobHostEntry(app));
  }
  writeFileSync(
    join(dir, "tsconfig.json"),
    JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: "es2022", module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, lib: ["es2022", "dom", "dom.iterable"], skipLibCheck: true, noUnusedLocals: false }, include: ["*.ts", "layers/*/*.ts"] }, null, 2),
  );
  writeFileSync(join(dir, "index.html"), html(app.name, `<script src="main.js"></script>`, false));
  return { appFile: join(dir, "app.ts"), specSource: spec };
}

// ---------------------------------------------------------------- the target module

async function compileTs(dir: string): Promise<string> {
  const t = await run(bin("tsc"), ["-p", "."], dir);
  if (!t.ok) return clean(t.out);
  const b1 = await run(bin("esbuild"), ["main.ts", "--bundle", "--format=iife", "--outfile=main.js", "--log-level=error"], dir);
  if (!b1.ok) return clean(b1.out);
  if (existsSync(join(dir, "focus-entry.ts"))) {
    const f = await run(bin("esbuild"), ["focus-entry.ts", "--bundle", "--format=iife", "--outfile=focus.js", "--log-level=error"], dir);
    if (!f.ok) return clean(f.out);
  }
  const b2 = await run(bin("esbuild"), ["test-entry.ts", "--bundle", "--format=esm", "--platform=node", "--outfile=test.mjs", "--log-level=error"], dir);
  if (!b2.ok) return clean(b2.out);
  if (existsSync(join(dir, "screen-entry.ts"))) {
    // The host entry: an ES module with no platform (default export { meta, start }).
    const h = await run(bin("esbuild"), ["screen-entry.ts", "--bundle", "--format=esm", "--platform=neutral", "--outfile=screen.mjs", "--log-level=error"], dir);
    if (!h.ok) return clean(h.out);
  }
  if (existsSync(join(dir, "job.ts"))) {
    // A job's entry for its host: an ES module whose default export is { run }.
    const j = await run(bin("esbuild"), ["job.ts", "--bundle", "--format=esm", "--outfile=job.mjs", "--log-level=error"], dir);
    if (!j.ok) return clean(j.out);
  }
  if (existsSync(join(dir, "job-host.ts"))) {
    // A job's host entry: an ES module with no platform (default export { meta, start }).
    const j = await run(bin("esbuild"), ["job-host.ts", "--bundle", "--format=esm", "--platform=neutral", "--outfile=job-host.mjs", "--log-level=error"], dir);
    if (!j.ok) return clean(j.out);
  }
  if (existsSync(join(dir, "through.ts"))) {
    // The client layers, for the test driver.
    const t = await run(bin("esbuild"), ["through.ts", "--bundle", "--format=esm", "--platform=node", "--outfile=through.mjs", "--log-level=error"], dir);
    if (!t.ok) return clean(t.out);
  }
  return "";
}

async function compileStyledTs(dir: string): Promise<string> {
  // Packages (preact) come from the installation: a config outside the build adds where they are, so
  // the build's own tsconfig.json is the same on every machine.
  const cfg = mkdtempSync(join(tmpdir(), "styled-tsc-"));
  writeFileSync(join(cfg, "tsconfig.json"), JSON.stringify({ extends: join(dir, "tsconfig.json"), compilerOptions: { paths: { "*": [join(ROOT, "node_modules/*")] } } }));
  const t = await run(bin("tsc"), ["-p", join(cfg, "tsconfig.json")], dir);
  rmSync(cfg, { recursive: true, force: true });
  if (!t.ok) return clean(t.out);
  const b = await run(bin("esbuild"), ["main.tsx", "--bundle", "--format=iife", "--outfile=main.js", "--log-level=error"], dir);
  return b.ok ? "" : clean(b.out);
}

async function openTs(dir: string, clock?: { now: string; today: string }): Promise<Session> {
  const mod = await import(pathToFileURL(join(dir, "test.mjs")).href + `?t=${Date.now()}`);
  const s = mod.start(clock);
  return { observe: async () => s.observe(), send: async (w) => s.send(w), calls: async () => (s.calls ? s.calls() : []), through: async () => (s.through ? s.through() : {}), data: async () => (s.data ? s.data() : undefined), restored: async () => (s.restored ? s.restored() : undefined), nav: async () => (s.nav ? s.nav() : null) };
}

export const tsTarget: TargetModule = {
  name: "ts",
  appFile: "app.ts",
  specFile: "spec.ts",
  fence: "ts",
  scaffold: scaffoldTs,
  compile: compileTs,
  compileStyled: compileStyledTs,
  prompt: {
    rules: `Target: TypeScript (strict mode). You write \`app.ts\`.
- Available: the standard library, the generated \`./spec.ts\` module, and \`./fmt.ts\`. No other imports, no DOM, no timers, no randomness, no Date.
- Import with explicit extensions: \`import type { … } from "./spec.ts"\`, \`import * as Fmt from "./fmt.ts"\`.
- Model must be treated as immutable: return new objects from update.
- The module must export exactly Model, init, update, view with these signatures:`,
    fmt: `Fmt.fixed(places: number, x: number): string   // exactly n decimals, half away from zero: fixed(2, 1.005) === "1.01"
Fmt.decimal(places: number, x: number): string // at most n decimals, trailing zeros removed: decimal(8, 0.1 + 0.2) === "0.3"
Fmt.money(x: number): string                    // fixed(2, x)
Fmt.int(n: number): string                      // plain digits
Fmt.clock(totalSeconds: number): string         // "m:ss" (or "h:mm:ss"): clock(1500) === "25:00"
Fmt.parseDecimal(text: string): number | null   // "-?digits([.,]digits)?", spaces trimmed
Fmt.parseInt(text: string): number | null
Fmt.roundTo(places: number, x: number): number      // round to n decimals, half away from zero
Fmt.roundUpTo(places: number, x: number): number    // round up (towards +infinity) to n decimals
Fmt.roundDownTo(places: number, x: number): number  // round down (towards -infinity) to n decimals
Fmt.cents(x: number): number                        // whole cents, half away from zero: cents(12.345) === 1235
// Dates ("YYYY-MM-DD") and moments ("YYYY-MM-DDTHH:MM") are strings; compare and sort them as text.
Fmt.addDays(date, n): Date                    // addDays("2026-02-27", 2) === "2026-03-01"
Fmt.daysBetween(from, to): number             // daysBetween("2026-09-24", "2026-10-01") === 7
Fmt.weekday(date): string                     // weekday("2026-09-24") === "Thursday"
Fmt.dateOf(dateTime): Date                    // dateOf("2026-09-24T09:30") === "2026-09-24"
Fmt.timeOf(dateTime): string                  // timeOf("2026-09-24T09:30") === "09:30"
Fmt.addMinutes(dateTime, n): DateTime         // addMinutes("2026-09-24T23:50", 15) === "2026-09-25T00:05"
Fmt.minutesBetween(from, to): number             // \`the minutes between A and B\`: negative when B comes first
Fmt.hoursBetween(from, to): number               // \`the hours between A and B\`: whole hours, toward zero: 09:00 → 10:59 is 1
Fmt.formatDate(date): string                  // formatDate("2026-09-04") === "4 Sep 2026"
Fmt.formatDateTime(dateTime): string          // formatDateTime("2026-09-04T09:05") === "4 Sep 2026 09:05"
Fmt.parseDate(text): Date | null              // only a date that exists
Fmt.parseDateTime(text): DateTime | null      // "YYYY-MM-DD HH:MM" or "YYYY-MM-DDTHH:MM"
// An order the spec writes (\`, earliest @due first, then lowest @id first\`) is Fmt.sortBy, never a sort of your own:
Fmt.sortBy(rows, [(r) => r.due, "asc"], [(r) => r.id, "asc"]): T[]   // stable; nothing (null) last in either direction; text by character codes; a choice by its place in the choice`,
    skeleton: (calls, through) => (calls ? TS_APP_SKELETON_CALLS.replace("import type { Call, Msg, Screen", through ? "import type { Call, Msg, Screen, Through" : "import type { Call, Msg, Screen") + (through ? TS_APP_SKELETON_THROUGH : "") : TS_APP_SKELETON),
    calls: `Calls (this app uses an API):
- \`init\` and \`update\` return \`{ model, calls }\`: the calls to make, in the order the steps say, as \`{ call: "tickets.createTicket", args: { subject, customer, priority } }\`. No step says "call": \`calls: []\`.
- \`on start\`: the calls \`init\` returns. \`on answer tickets.createTicket\`: the message \`{ tag: "TicketsCreateTicketAnswered", answer }\`; \`answer\` is one of the statuses the contract declares (\`{ status: 201, body: Ticket }\`, \`{ status: 400, body: Problem }\`) or \`{ status: 0, error }\` (no valid answer).
- "if its status is 201" is \`answer.status === 201\`; "its body" is \`answer.body\`. "otherwise" covers every other status, 0 included.
- To take an effect back (\`undo @pay.charge\`): the call is \`{ undo: "pay.charge", answer: <the answer the original call got> }\`, with \`args\` too when the undo's binding reads the original params. The reply is the \`…Answered\` message of the endpoint the contract names in \`undone by\`.
- Every argument of a call is given; an absent optional one is \`null\`.`,
    through: "- Export `through(model: Model): Through` too: for each api with a client layer, the params bound to state under `through` in the spec, read from the model. The harness adds the config to every call and to the api's event stream.",
    clock: `Clock (this app reads @now or @today): \`init(clock)\`, \`update(msg, model, clock)\` and \`view(model, clock)\` take the clock (type \`Clock\` from spec.ts) as their LAST argument. \`@now\` is \`clock.now\` (a DateTime), \`@today\` is \`clock.today\` (a Date). Compute with the Fmt date helpers; never store the clock in the model unless the spec says to remember a moment.`,
    data: "Data (this spec has sentences in `always`, stored state, lists a reference points into, or lists inside rows): also export `data(model: Model): Data` (the `Data` type in spec.ts: every state field, with the value the model holds now). The harness checks the `always` sentences, and that the keys of those lists stay unique, on it after every step; keep it exact, never computed differently from the model.",
    screens: "Screens (this spec has several): `update(msg, model, route)` and `view(model, route)` get where the app is (`Route` in spec.ts: `route.screen` names the screen, its path params are fields, so `@id` is `route.id`); `view` returns that screen's variant of `Screen` (`{ screen: \"ticket\", … }`). `update` returns `{ model, go }` (with calls: `{ model, calls, go }`): `go` is the route of a `go to` step (`{ screen: \"ticket\", id: … }`), `\"back\"` for `go back`, or left out. When a screen is shown (a link, an address, going back), the harness sends `{ tag: \"ScreenOpened\", route }`: do what `on open <that screen>` says, and nothing for a screen without one. The route is the harness's: never keep a copy in the model. With a clock, it comes last: `view(model, route, clock)`, `update(msg, model, route, clock)`.",
    started: "On start (this spec has `stored` fields and `on start`): `on start` is the message `{ tag: \"Started\" }`, handled in `update` like any other; it is not `init`. `init()` is the app as it starts from the spec's defaults and does nothing else (with calls: `{ model, calls: [] }`). The harness starts the app with `init`, puts the stored fields back with `restore`, and then sends `{ tag: \"Started\" }`, so `on start` sees what the app remembered. It does this every time the app starts, a restart too.",
    stored: "Stored state (this spec has `stored` fields): also export `data(model: Model): Data` and `restore(saved: Stored, model: Model): Model`. `restore(saved, model)` gets a freshly started model and puts the saved values of the stored fields into it; everything else stays as it starts. Anything the model keeps that depends on stored fields (a next id, a cache) must be brought in line with the restored values. The harness saves `data` after every update and restores it when the app starts again.",
    platform: "Platform functions (this spec imports one): a sentence that names a function (`the @sha256 of the given @text`) calls exactly that function, imported from `./spec.ts`. They are the installation's reviewed code: never write your own version of what they do.",
    draws: `Draws (this spec draws random values): \`update\` takes the event's draws (type \`Draws\` from spec.ts) as its LAST argument, after the route and the clock when there are: \`update(msg, model, draws)\`, \`update(msg, model, clock, draws)\`. Each place a sentence draws (\`a random @Die\`, \`a random @Code not among …\`, \`3 random @Die\`, \`a random one of @xs\`, \`@xs shuffled\`) is one function of \`Draws\`, named after its handler and its place there (\`draws.roll1()\`, \`draws.roll2()\`, \`draws.deal1(xs)\`): call exactly that function where that sentence runs, once per value the sentence needs, in the order the steps say, and nowhere else (not in \`view\`, not ahead of time). Pass what the sentence reads: the list to shuffle or pick from, the values taken, how many; inside a \`for each\`, the row's index first (0 for the first row the loop visits). A value that later steps use again is kept (a variable, the model), never drawn again. Never make randomness yourself (no Math.random, no crypto): a module that does is rejected.`,
  },
  open: openTs,
  job: true,
};
