// The schema of the language: every keyword of an Intent spec written in dsl-lang, the block it takes and
// where it may stand. `.dsl/intent.json` is this schema as dsl-lang reads it (https://dsl-lang.io/docs/schemas):
// an editor with the dsl-lang language server checks and completes every `*.intent.dsl` against it, and the
// compiler checks a spec against it before it reads one word (lower.ts). `intent schema` prints it;
// tests/dsl.test.ts keeps the file and this module the same.
import type { Keyword, Parameter, Schema } from "./syntax.ts";

/** What a spec is: the one statement of a file. */
export const ROOTS = ["app", "bundle", "contract", "layer", "platform"];
/** What stands on a screen. */
export const ELEMENTS = ["heading", "text", "field", "button", "checkbox", "select", "list", "section", "progress", "use", "slot"];
/** What an example says of an element: `see(add, disabled)`. */
export const STATES = ["disabled", "enabled", "hidden", "shown", "checked", "unchecked"];
/** What `steer(api, fault)` makes an api do, and how the compiler's lines write it. */
export const FAULTS: Record<string, string> = { loseRequest: "lose request", loseAnswer: "lose answer", duplicate: "duplicate", slow: "slow", restartAfterEffect: "restart after effect", expireKeys: "expire keys", fail: "fail" };

const FACTS = ["visibleWhen", "enabledWhen", "tone", "look"];
const BODY = ["step", "if", "elseIf", "else", "forEach", "answer", "stop"];
const STEPS = ["type", "click", "toggle", "choose", "press", "open", "goBack", "restart", "snapshot", "size", "tick", "wait", "see", "call", "given", "request", "steer", "steerRandom"];
const BLOCKS = ["state", "derive", "screen", "on", "always", "rules", "example"];
const TYPES = ["refined", "record", "choice", "union"];
const HEADER = ["purpose", "language", "import"];
const TABLE = ["columns", "row"];

type Entry = Keyword & { usage: string };
const k = (usage: string, description: string, more: Keyword = {}): Entry => ({ usage, description, ...more });
const str = (name: string): Parameter => ({ name, type: "string" });
const num = (name: string): Parameter => ({ name, type: "number" });
const any = (name: string): Parameter => ({ name, type: "any" });
const opt = (p: Parameter): Parameter => ({ ...p, optional: true });
/** The name a statement gives what it declares, where the file has one statement of that keyword and name: another statement can refer to it. */
const NAME: Parameter = { name: "name", type: "name" };
/** An element of this file, by its name: `click(add)`. */
/** The elements that have a name: what a step or a handler can refer to. */
export const NAMED = ELEMENTS.filter((e) => e !== "heading");
const ELEMENT: Parameter = { name: "element", ref: NAMED };
/** An element declared elsewhere, by a text: one of a component (`click(pager, part = "next")`) or of the app this one extends. */
const PART = opt(str("part"));
const SHOWN = [opt(str("is")), opt(any("as"))];
const ROWS = [opt(any("row")), opt(any("of")), opt(any("inRow")), opt(any("inOf"))];

const KEYWORDS: Record<string, Entry> = {
  // ---- what a spec is
  app: k("app(\"Name\") { … }", "An app: its data, its screens or endpoints, what happens, and the examples that prove it.", {
    arguments: [NAME],
    block: [...HEADER, "profile", "extends", "implements", "uses", "behind", "sizes", "examplesStartAt", "clock", "every", "everyEndpoint", "event", "endpoint", "access", ...TYPES, "design", "component", ...BLOCKS, "override", "addTo", "dropElement", "dropExample", "dropHandler"],
    required: ["language"],
    single: ["language", "profile", "extends", "implements", "sizes", "examplesStartAt", "clock", "design", "access"],
  }),
  bundle: k("bundle(\"area.name\") { … }", "A library: records, choices, types, components and a design that other specs import.", {
    arguments: [NAME], block: [...HEADER, ...TYPES, "design", "component"], required: ["language"], single: ["language", "design"],
  }),
  contract: k("contract(\"area.name\") { … }", "What goes over the wire of an api, never how: types, endpoint signatures with their answers, events and examples.", {
    arguments: [NAME], block: [...HEADER, "profile", ...TYPES, "endpoint", "event", "everyEndpoint", "examplesStartAt", "example"], required: ["language"], single: ["language", "profile", "examplesStartAt"],
  }),
  layer: k("layer(\"area.name\") { … }", "What wraps every request of an api, or every call of a client.", {
    arguments: [NAME],
    block: [...HEADER, ...TYPES, "param", "provides", "beforeEveryRequest", "afterEveryAnswer", "beforeEveryCall", "actsAs", "examplesWith", "examplesStartAt", "example"],
    required: ["language"],
    single: ["language", "beforeEveryRequest", "afterEveryAnswer", "beforeEveryCall", "actsAs", "examplesWith", "examplesStartAt"],
  }),
  platform: k("platform(\"area.name\") { … }", "Functions the installation implements: their signatures, the records they take and give, and examples.", {
    arguments: [NAME], block: [...HEADER, ...TYPES, "function", "example"], required: ["language", "function"], single: ["language"],
  }),
  purpose: k('purpose("What it is for.")', "What the spec is for, in a sentence. Comes first in the block.", { arguments: [str("text")] }),
  language: k("language(2)", "The lowest language version the spec needs.", { arguments: [any("version")] }),
  profile: k("profile(api)", "The vocabulary of the app: `ui` (the default), `api` or `job`.", { arguments: [any("profile")] }),
  import: k("import(std.list) or import(std.list.Pager, as = TicketPager)", "A bundle, or one name of it.", { arguments: [any("what"), opt(any("as"))] }),
  extends: k("extends(support.helpdesk)", "The published app this spec refines.", { arguments: [any("app")] }),
  implements: k("implements(support.ticketsApi)", "The contract this api implements.", { arguments: [any("contract")] }),
  uses: k("uses(support.ticketsApi, as = tickets, only = listOf(listTickets, ticketCreated)) { … }", "A contract this app calls, and the name it calls it by.", { arguments: [any("contract"), opt(any("as")), opt(any("only"))], block: ["testedWith", "through"], single: ["testedWith", "through"] }),
  testedWith: k('testedWith("api/tickets.intent.dsl")', "The spec of the provider the examples run against.", { arguments: [str("spec")] }),
  through: k("through(std.http.key) { set(key, apiKey) }", "The client's layer every call goes through.", { arguments: [any("layer")], block: ["set"] }),
  behind: k("behind(\"cors\", std.http.cors) { set(origins, \"https://desk.example\") }", "A layer this api runs behind, by the name the spec gives it.", { arguments: [NAME, any("layer")], block: ["set"] }),
  set: k('set(name, value) or set(name) { … } with its rows', "The value of a param: one value or more, a state field, or the rows of a list.", { block: TABLE }),
  sizes: k("sizes(Compact, Standard)", "The sizes a host shows the screen at, the default first."),
  examplesStartAt: k('examplesStartAt("2026-01-05 09:00")', "The clock at the start of every example.", { arguments: [str("at")] }),
  clock: k("clock(1s)", "How often the app's clock ticks.", { arguments: [any("every")] }),
  every: k("every(15m) { step(\"…\") }", "Recurring work of an api.", { arguments: [any("every")], block: BODY }),
  everyEndpoint: k("everyEndpoint { answers(401, Problem) }", "What any endpoint may answer.", { block: ["answers"], required: ["answers"] }),
  event: k("event(\"ticketCreated\", Ticket)", "Something an api announces, and what it carries.", { arguments: [NAME, any("type")] }),
  endpoint: k('endpoint("createTicket", POST, "/tickets") { … }', "An endpoint: its params, its answers and what happens. Without method and path, the signature comes from the contract.", {
    arguments: [NAME, opt(any("method")), opt(str("path"))], block: ["path", "query", "body", "answers", "returns", "effect", "undoneBy", ...BODY], single: ["returns", "effect", "undoneBy"],
  }),
  path: k("path(\"id\", Int)", "A param in the path of an endpoint or a screen.", { arguments: [str("name"), any("type")] }),
  query: k("query(\"status\", Status)", "A param in the query of an endpoint.", { arguments: [str("name"), any("type")] }),
  body: k("body(\"subject\", Text)", "A param in the body of an endpoint.", { arguments: [str("name"), any("type")] }),
  answers: k("answers(201, Ticket)", "A status the endpoint may answer, and the type of its body.", { arguments: [num("status"), opt(any("type"))] }),
  returns: k("returns(List(Ticket))", "What the endpoint gives when all goes well.", { arguments: [any("type")] }),
  effect: k("effect(external) or effect(external, of = amount)", "The endpoint reaches outside the system: money, mail, another company's service.", { arguments: [any("kind"), opt(any("of"))] }),
  undoneBy: k('undoneBy(refund, payment = "@charge.body.id")', "The endpoint that takes this one's effect back."),
  access: k('access { rule("an @Agent may call @myTickets") }', "Who may call which endpoint and hear which event.", { block: ["roles", "rule"], required: ["rule"], single: ["roles"] }),
  roles: k("roles(grants)", "The state list that holds who has which role.", { arguments: [any("list")] }),
  rule: k('rule("no two @tickets have the same @id")', "A sentence that always holds: over the data in `always`, for the reader in `rules`, of who may do what in `access`."),

  // ---- data
  refined: k('refined("Email", Text, matching = "^.+@.+$")', "A base type with a rule: `matching`, `minLength`/`maxLength`, `count` with `alphabet` or `chars`, `min`/`max`.", { arguments: [NAME, any("base"), opt(str("matching")), opt(any("min")), opt(any("max")), opt(num("minLength")), opt(num("maxLength")), opt(num("count")), opt(str("alphabet")), opt(str("chars"))] }),
  record: k("record(\"Ticket\") { … }", "A record and its fields.", { arguments: [NAME], block: ["key", "has"], single: ["key"] }),
  key: k("key(\"id\", Int)", "The field another record's `ref` holds.", { arguments: [str("name"), any("type"), opt(any("default"))] }),
  has: k("has(\"name\", Type, default)", "A field of a record, or a value of the state (which needs its default); with a block, its rows.", { arguments: [str("name"), any("type"), opt(any("default"))], block: TABLE }),
  stored: k("stored(\"theme\", Theme, Light)", "A value of the state that is kept between visits.", { arguments: [str("name"), any("type"), opt(any("default"))], block: TABLE }),
  columns: k("columns(id, subject)", "The fields the rows below give, in order."),
  row: k('row(1, "Cannot log in")', "One row: a value for each column."),
  choice: k('choice("Status", Open, Pending, Solved) or choice("Sort", Newest("Newest first"), Oldest("Oldest first", wire = "old"))', "A value that is one of a few names, each with its label and wire name if it has one."),
  union: k("union(\"Schedule\", Daily, Weekly, by = kind)", "A value that is one of several records, told apart by a tag field on the wire."),
  state: k("state { has(\"count\", Int, 0) }", "What the app remembers.", { block: ["has", "stored"] }),
  derive: k('derive { let("shown", "the @items that are not @done") }', "Values that follow from the state.", { block: ["let"] }),
  let: k('let("name", "sentence") or let("total", Decimal, "sentence")', "A derived value: a sentence, and its type if you want it checked."),

  // ---- the look
  design: k("design { look(\"…\") color(brand, indigo) font(sans) }", "The design of the app.", { block: ["look", "color", "font", "radius", "density"], single: ["font", "radius", "density"] }),
  look: k('look("A calm, modern admin.")', "How it looks, in words.", { arguments: [str("text")] }),
  color: k("color(brand, indigo)", "A palette for a role: brand, neutral, accent, success, warning, danger, info.", { arguments: [any("role"), any("palette")] }),
  font: k("font(sans)", "sans, serif or mono.", { arguments: [any("font")] }),
  radius: k("radius(large)", "none, small, medium, large, xl or full.", { arguments: [any("radius")] }),
  density: k("density(comfortable)", "compact, comfortable or spacious.", { arguments: [any("density")] }),
  component: k('component("StatCard", "A small label above a large number.", as = card) or component("Pager") { … }', "A look for elements (`as = StatCard`), or with params and blocks a piece of behaviour an app uses.", {
    arguments: [NAME, opt(str("look")), opt(any("as")), opt(any("of"))], block: ["look", "param", "examplesWith", ...BLOCKS], single: ["examplesWith"],
  }),
  param: k('param("size", Int, default = 5, doc = "Rows per page")', "A param of a component or a layer.", { arguments: [str("name"), opt(any("type")), opt(any("default")), opt(str("doc"))] }),
  examplesWith: k("examplesWith { set(size, 2) }", "What the examples run with: the params, and for a component also sample records and choices, the state of its host and its slots.", { block: ["set", "has", "stored", "fill", "record", "choice", "union"] }),

  // ---- screens
  screen: k('screen { … } or screen("ticket", "/tickets/{id}") { path("id", Int) … }', "What is on screen. An app with several screens gives each a name and a path.", { arguments: [opt(NAME), opt(str("path"))], block: ["path", ...ELEMENTS] }),
  heading: k('heading("Today")', "A heading.", { arguments: [str("text"), opt(any("as"))] }),
  text: k('text("count"), text("left", "{number of @items not @done} left") or text("total", is = "the sum of …")', "Shows a value: the state or derived value of its name, a template, or a sentence.", { arguments: [NAME, opt(str("template")), ...SHOWN], block: FACTS }),
  field: k('field("draft", "New item")', "A field the user types in: it edits the state of its name.", { arguments: [NAME, opt(str("label")), ...SHOWN], block: FACTS }),
  button: k('button("add", "Add")', "A button.", { arguments: [NAME, opt(str("label")), ...SHOWN], block: FACTS }),
  checkbox: k('checkbox("done", "Done")', "A checkbox: it edits the Bool of its name.", { arguments: [NAME, opt(str("label")), ...SHOWN], block: FACTS }),
  select: k('select("filter", "Show") or select("assignee", "Assignee", from = people.name)', "A choice among values: those of the choice of its state, or of a field of a list.", { arguments: [NAME, opt(str("label")), ...SHOWN, opt(any("from"))], block: FACTS }),
  progress: k('progress("share", "Solved", is = "the share of …")', "A number shown as progress, 0 to 100.", { arguments: [NAME, opt(str("label")), ...SHOWN], block: FACTS }),
  list: k("list(\"shown\", of = Item) { … }", "A row per item, with the elements of a row in its block.", { arguments: [NAME, any("of"), ...SHOWN], block: [...FACTS, ...ELEMENTS] }),
  section: k("section(\"sidebar\", as = sidebar) { … }", "A group of elements.", { arguments: [NAME, opt(str("label")), ...SHOWN], block: [...FACTS, ...ELEMENTS] }),
  use: k("use(\"pager\", Pager) { set(items, sorted) }", "A component on this screen, by the name the app gives it.", { arguments: [NAME, any("component")], block: ["set", "fill", "visibleWhen", "look"] }),
  fill: k("fill(body) { field(\"reason\", \"Reason\") }", "The app's own elements for a slot of the component.", { arguments: [any("slot")], block: ELEMENTS }),
  slot: k('slot("body", "What the dialog asks.")', "A place in a component's screen that the app fills with its own elements.", { arguments: [NAME, opt(str("doc"))], block: ELEMENTS }),
  visibleWhen: k('visibleWhen("@shown is empty")', "The element is there only when this holds."),
  enabledWhen: k('enabledWhen("@draft is not blank")', "The button can be clicked only when this holds."),
  tone: k('tone(danger) or tone(danger, when = "@stock is below 5")', "What the element's state means: neutral, muted, info, success, warning or danger.", { arguments: [any("tone"), opt(str("when"))] }),

  // ---- behaviour
  on: k('on(click, add) { step("…") }, on(tick) { … }, on(open, of = ticket) { … } or on(answer, of = tickets.createTicket) { … }', "What happens when the user acts on an element, when the clock ticks, when a screen opens, or when an answer or an event arrives (`of =` names the screen, the answer or the event).", { arguments: [any("what"), opt(ELEMENT), PART, opt(any("of"))], block: BODY, required: [] }),
  step: k('step("increase @count by 1")', "One thing that happens, in a sentence. A text in it stands between single quotes."),
  if: k('if("@draft is blank") { … }', "The steps in its block happen only when this holds.", { block: BODY }),
  elseIf: k('elseIf("@count is above 9") { … }', "Right after an `if`: otherwise, when this holds.", { block: BODY }),
  else: k("else { … }", "Right after an `if`: otherwise.", { block: BODY }),
  forEach: k('forEach("ticket", in = tickets, whose = "@status is @Open") { … }', "The steps in its block happen for every item of the list.", { arguments: [str("name"), any("in"), opt(str("whose")), opt(str("where"))], block: BODY }),
  answer: k('answer("201 with the new @Ticket")', "What an endpoint answers."),
  stop: k("stop", "Nothing more happens.", { arguments: [] }),
  always: k('always { see(shown, rows = atMost(5)) }', "What holds after every step: checks of the screen, and sentences over the data.", { block: ["see", "rule"] }),
  rules: k('rules { rule("…") }', "What the reader has to know. `rules(by = ai)` are an LLM's.", { arguments: [opt(any("by"))], block: ["rule"], required: ["rule"] }),
  beforeEveryRequest: k("beforeEveryRequest { … }", "What a layer does before the api sees a request.", { block: BODY }),
  afterEveryAnswer: k("afterEveryAnswer { … }", "What a layer does to every answer.", { block: BODY }),
  beforeEveryCall: k("beforeEveryCall { … }", "What a client's layer does to every call that goes out.", { block: BODY }),
  provides: k("provides(\"caller\", Text)", "A value a layer hands to the api behind it.", { arguments: [str("name"), any("type")] }),
  actsAs: k("actsAs(header = keyHeader, secret = secret, in = keys, owner = owner)", "How a test acts as a caller: the header it sends, and the key that is theirs.", { arguments: [any("header"), any("secret"), any("in"), any("owner")] }),
  function: k("function(\"sha256\", Text, text = Text)", "A function of a platform: its name, what it gives, and its params."),

  // ---- refinement
  override: k("override { button(\"send\", \"Send now\") }", "Replaces one thing of the base: an element, a derived value, a state value, a handler or a component.", { block: ["let", "has", "on", "component", ...ELEMENTS] }),
  addTo: k("addTo(inbox, after = filters) { … }", "Adds elements to a section of the base.", { arguments: [any("section"), opt(any("after"))], block: ELEMENTS }),
  dropElement: k("dropElement(export)", "Leaves an element of the base out.", { arguments: [any("element")] }),
  dropExample: k('dropExample("exporting")', "Leaves an example of the base out.", { arguments: [str("example")] }),
  dropHandler: k("dropHandler(click, export)", "Leaves a handler of the base out.", { arguments: [any("what"), any("element")] }),

  // ---- examples
  example: k('example("adding an item") { … }', "A session that proves the spec: what the user does, and what is there to see.", { arguments: [str("name")], block: STEPS }),
  type: k('type("Milk", into = draft)', "The user types into a field.", { arguments: [str("text"), opt({ ref: ["field"], name: "into" }), PART, ...ROWS] }),
  click: k('click(add), click(remove, row = 1) or click(pager, part = "next")', "The user clicks an element of this file, or with `part =` one of a component or of the app this one extends.", { arguments: [opt(ELEMENT), PART, ...ROWS] }),
  toggle: k("toggle(done, row = 1)", "The user flips a checkbox.", { arguments: [opt({ ...ELEMENT, ref: ["checkbox"] }), PART, ...ROWS] }),
  choose: k("choose(Open, in = filter)", "The user chooses a value of a select.", { arguments: [any("value"), opt({ ref: ["select"], name: "in" }), PART, ...ROWS] }),
  press: k("press(Escape) or press(Escape, in = ask)", "The user presses a key.", { arguments: [any("key"), opt({ ...ELEMENT, name: "in" }), PART] }),
  open: k('open("/tickets/3")', "The user opens an address.", { arguments: [str("address")] }),
  goBack: k("goBack", "The user goes back.", { arguments: [] }),
  restart: k("restart", "The app starts again: what is `stored` is still there.", { arguments: [] }),
  snapshot: k('snapshot("inbox")', "A picture of the screen, by name.", { arguments: [str("name")] }),
  size: k("size(Compact)", "The host shows the screen at this size.", { arguments: [any("size")] }),
  tick: k("tick or tick(3)", "The clock ticks.", { arguments: [opt(num("times"))] }),
  wait: k("wait(30m)", "Time passes.", { arguments: [any("duration")] }),
  see: k('see(count, 2), see(add, disabled), see(stock, atLeast(0)), see(shown, rows = 3) or see(title, "Milk", row = 1)', "What is there to see: a value, a state, a number compared, a number of rows or a tone; `row =` names the row, `every =` checks every row of a list.", { arguments: [any("what"), opt(any("value")), opt(any("rows")), opt(any("tone")), opt(any("every")), ...ROWS] }),
  call: k('call(createTicket, subject = "Printer", priority = Urgent) or call(solveTicket, as("Ann"), id = 4)', "A call of an endpoint (or a platform's function) with its params."),
  given: k('given(key, "")', "In a layer's example: a param's value from here on.", { arguments: [any("param"), any("value")] }),
  request: k('request(OPTIONS, "/tickets", header(origin, "https://desk.example"))', "A raw request."),
  steer: k("steer(tickets, loseAnswer) or steer(tickets, fail, 2)", `Makes an api misbehave: ${Object.keys(FAULTS).join(", ")}.`, { arguments: [any("api"), any("fault"), opt(num("times"))] }),
  steerRandom: k("steerRandom(PickupCode, \"123456\"), steerRandom(shuffle, keeps) or steerRandom(pick, 2)", "The next draws: a type's values, a shuffle's order, a pick."),
};

export const USAGE: Record<string, string> = Object.fromEntries(Object.entries(KEYWORDS).map(([name, e]) => [name, e.usage]));

/** The schema as dsl-lang reads it. */
export const SCHEMA: Schema = {
  root: ROOTS,
  keywords: Object.fromEntries(
    Object.entries(KEYWORDS).map(([name, { usage, description, required, ...rest }]) => [name, { description: `${description} As in: ${usage}`, ...rest, ...(required?.length ? { required } : {}) }]),
  ),
};

/** `.dsl/intent.json`, byte for byte. */
export const schemaJson = (): string => JSON.stringify(SCHEMA, null, 2) + "\n";
