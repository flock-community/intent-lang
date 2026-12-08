// The schema of the language: every keyword of an Intent spec written in dsl-lang, the block it takes and
// where it may stand. `.dsl/intent.json` is this schema as dsl-lang reads it (https://dsl-lang.io/docs/schemas):
// an editor with the dsl-lang language server checks and completes every `*.intent.dsl` against it, and the
// compiler checks a spec against it before it reads one word (lower.ts). `intent schema` prints it;
// tests/dsl.test.ts keeps the file and this module the same.
import type { Keyword, Schema } from "./syntax.ts";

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
const S = "string", N = "number", A = "any";

const KEYWORDS: Record<string, Entry> = {
  // ---- what a spec is
  app: k("app(Name) { … }", "An app: its data, its screens or endpoints, what happens, and the examples that prove it.", {
    arguments: [A],
    block: [...HEADER, "profile", "extends", "implements", "uses", "behind", "sizes", "examplesWith", "examplesStartAt", "clock", "every", "everyEndpoint", "contract", "event", "endpoint", "operation", "access", ...TYPES, "design", "component", ...BLOCKS, "override", "addTo", "dropElement", "dropExample", "dropHandler"],
    required: ["language"],
    single: ["language", "profile", "extends", "implements", "contract", "sizes", "examplesWith", "examplesStartAt", "clock", "design", "access"],
  }),
  bundle: k("bundle(area.name) { … }", "A library: records, choices, types, components and a design that other specs import.", {
    arguments: [A], block: [...HEADER, ...TYPES, "design", "component"], required: ["language"], single: ["language", "design"],
  }),
  // One keyword, two places: a spec of its own (the ports of a service, what goes over the wire of an api; or the
  // ports of a component, so that several components can implement it), and the first block of a module (a
  // component, a service, a layer). A schema says of a keyword what its block holds, not where it stands, so the
  // block is all the lists; lower.ts says what belongs where, and asks a contract of its own for its `language`.
  contract: k("contract(area.name) { … } or contract(area.name, of = T) { … } as a spec of its own, or, as a block, contract { … }: in a component param(…) provides(…) operation(…) event(…) screen { … } always { … } example(\"…\") { … }, at the top of a service event(…) endpoint(name, METHOD, \"/path\", \"…\") { … }, in a layer param(…) provides(…)", "A spec of its own, of one kind. The contract of a service: what goes over the wire of an api, never how (types, endpoint signatures with their answers, events and examples). The contract of a component: what a `contract` block of a component holds (its ports, the elements examples may drive, its `always` checks and its examples), with the records and choices they need, so that a component of any library can name it with `implements(area.name)`. As a block it says what the module's user gets to read, each port with its sentence. In a component: its ports and the elements examples may drive (nothing outside the component reaches past them), and the `always` checks and examples that prove it, which name only those. At the top of a service: its events and the signatures of its endpoints (the steps stand in `endpoint(name) { … }` after it). In a layer: its params and what it provides.", {
    arguments: [A], block: [...HEADER, "profile", ...TYPES, "endpoint", "event", "everyEndpoint", "examplesStartAt", "example", "param", "provides", "operation", "screen", "always"], single: ["language", "profile", "examplesStartAt", "screen"],
  }),
  layer: k("layer(area.name) { … }", "What wraps every request of an api, or every call of a client.", {
    arguments: [A],
    block: [...HEADER, ...TYPES, "contract", "param", "provides", "beforeEveryRequest", "afterEveryAnswer", "beforeEveryCall", "actsAs", "examplesWith", "examplesStartAt", "example"],
    required: ["language"],
    single: ["language", "contract", "beforeEveryRequest", "afterEveryAnswer", "beforeEveryCall", "actsAs", "examplesWith", "examplesStartAt"],
  }),
  platform: k("platform(area.name) { … }", "A contract the installation implements in reviewed code: its operations, the records they take and give, and examples.", {
    arguments: [A], block: [...HEADER, ...TYPES, "operation", "example"], required: ["language", "operation"], single: ["language"],
  }),
  purpose: k('purpose("What it is for.")', "What the spec is for, in a sentence. Comes first in the block.", { arguments: [S] }),
  language: k("language(3)", "The language the spec is written in: 3, the one language this compiler reads.", { arguments: [N] }),
  profile: k("profile(api)", "The vocabulary of the app: `ui` (the default), `api` or `job`.", { arguments: [A] }),
  import: k("import(std.list) or import(std.list.Pager, as = TicketPager)", "A bundle, or one name of it.", { arguments: [A] }),
  extends: k("extends(support.helpdesk)", "The published app this spec refines.", { arguments: [A] }),
  implements: k("implements(support.ticketsApi) in an app, or implements(std.pager) as the first line of a component", "The contract this module implements: a contract that stands in a file of its own. In an api, the contract of a service. In a behaviour component, the contract of a component: the line takes the place of the `contract` block.", { arguments: [A] }),
  uses: k("uses(support.ticketsApi, as = tickets, only = listOf(listTickets, ticketCreated)) { … }", "A contract this app calls, and the name it calls it by.", { arguments: [A], block: ["through"], single: ["through"] }),
  through: k("through(std.http.sendKey) { set(key, apiKey) }", "The client's layer every call goes through.", { arguments: [A], block: ["set"] }),
  behind: k("behind(cors, std.http.cors) { set(origins, \"https://desk.example\") }", "A layer this api runs behind, by the name the spec gives it.", { arguments: [A, A], block: ["set"] }),
  set: k('set(name, value) or set(name) { … } with its rows', "The value of a param: one value or more, a state field, or the rows of a list.", { arguments: [A, A], block: TABLE }),
  sizes: k("sizes(Compact, Standard)", "The sizes a host shows the screen at, the default first.", { arguments: [A, A] }),
  examplesStartAt: k('examplesStartAt("2026-01-05 09:00")', "The clock at the start of every example.", { arguments: [S] }),
  clock: k("clock(1s)", "How often the app's clock ticks.", { arguments: [A] }),
  every: k("every(15m) { step(\"…\") }", "Recurring work of an api.", { arguments: [A], block: BODY }),
  everyEndpoint: k("everyEndpoint { answers(401, Problem) }", "What any endpoint may answer.", { block: ["answers"], required: ["answers"] }),
  event: k('event(ticketCreated, Ticket, "a ticket was created, by anyone")', "Something an api or a component announces, what it carries, and its sentence: what happened, as the one who hears it reads it.", { arguments: [A, A, S] }),
  endpoint: k('endpoint(createTicket, POST, "/tickets", "makes a ticket and announces it") { … } in a contract, and endpoint(createTicket) { … } with its steps', "An endpoint. In a contract: its method, its path, its sentence (what it does, as the one who calls it reads it), its params and its answers. In the app, by its name alone: what happens.", {
    arguments: [A, A, S, S], block: ["path", "query", "body", "answers", "returns", "effect", "undoneBy", ...BODY], single: ["returns", "effect", "undoneBy"],
  }),
  path: k("path(id, Int)", "A param in the path of an endpoint or a screen.", { arguments: [A, A] }),
  query: k("query(status, Status)", "A param in the query of an endpoint.", { arguments: [A, A] }),
  body: k("body(subject, Text)", "A param in the body of an endpoint.", { arguments: [A, A] }),
  answers: k("answers(201, Ticket)", "A status the endpoint may answer, and the type of its body.", { arguments: [N, A] }),
  returns: k("returns(List(Ticket))", "What the endpoint gives when all goes well. In a platform's operation: the operation is done at once and gives a value of this type.", { arguments: [A] }),
  effect: k("effect(external) or effect(external, of = amount)", "The endpoint reaches outside the system: money, mail, another company's service.", { arguments: [A] }),
  undoneBy: k('undoneBy(refund, payment = "@charge.body.id")', "The endpoint that takes this one's effect back.", { arguments: [A] }),
  access: k('access { rule("an @Agent may call @myTickets") }', "Who may call which endpoint and hear which event.", { block: ["roles", "rule"], required: ["rule"], single: ["roles"] }),
  roles: k("roles(grants)", "The state list that holds who has which role.", { arguments: [A] }),
  rule: k('rule("no two @tickets have the same @id")', "A sentence that always holds: over the data in `always`, for the reader in `rules`, of who may do what in `access`.", { arguments: [S] }),

  // ---- data
  refined: k('refined(Email, Text, matching = "^.+@.+$")', "A base type with a rule: `matching`, `minLength`/`maxLength`, `count` with `alphabet` or `chars`, `min`/`max`.", { arguments: [A, A] }),
  record: k("record(Ticket) { … }", "A record and its fields.", { arguments: [A], block: ["key", "has"], single: ["key"] }),
  key: k("key(id, Int)", "The field another record's `ref` holds.", { arguments: [A, A] }),
  has: k("has(name, Type, default)", "A field of a record, or a value of the state (which needs its default); with a block, its rows.", { arguments: [A, A, A], block: TABLE }),
  stored: k("stored(theme, Theme, Light)", "A value of the state that is kept between visits.", { arguments: [A, A, A], block: TABLE }),
  columns: k("columns(id, subject)", "The fields the rows below give, in order.", { arguments: [A] }),
  row: k('row(1, "Cannot log in")', "One row: a value for each column.", { arguments: [A] }),
  choice: k('choice(Status, Open, Pending, Solved) or choice(Sort, Newest("Newest first"), Oldest("Oldest first", wire = "old"))', "A value that is one of a few names, each with its label and wire name if it has one.", { arguments: [A, A] }),
  union: k("union(Schedule, Daily, Weekly, by = kind)", "A value that is one of several records, told apart by a tag field on the wire.", { arguments: [A, A] }),
  state: k("state { has(count, Int, 0) }", "What the app remembers.", { block: ["has", "stored"] }),
  derive: k('derive { let(shown, "the @items that are not @done") }', "Values that follow from the state.", { block: ["let"] }),
  let: k('let(name, "sentence") or let(total, Decimal, "sentence")', "A derived value: a sentence, and its type if you want it checked.", { arguments: [A, S] }),

  // ---- the look
  design: k("design { look(\"…\") color(brand, indigo) font(sans) }", "The design of the app.", { block: ["look", "color", "font", "radius", "density"], single: ["font", "radius", "density"] }),
  look: k('look("A calm, modern admin.")', "How it looks, in words.", { arguments: [S] }),
  color: k("color(brand, indigo)", "A palette for a role: brand, neutral, accent, success, warning, danger, info.", { arguments: [A, A] }),
  font: k("font(sans)", "sans, serif or mono.", { arguments: [A] }),
  radius: k("radius(large)", "none, small, medium, large, xl or full.", { arguments: [A] }),
  density: k("density(comfortable)", "compact, comfortable or spacious.", { arguments: [A] }),
  component: k('component(StatCard, "A small label above a large number.", as = card), component(Pager) { contract { … } … } or component(Pager) { implements(std.pager) … }', "A look for elements (`as = StatCard`), or with a contract and blocks a piece of behaviour an app uses. Its contract is its `contract` block, or the contract of another file that `implements` names.", {
    arguments: [A, S], block: ["look", "contract", "implements", "param", "examplesWith", "operation", ...BLOCKS], single: ["contract", "implements", "examplesWith"],
  }),
  param: k('param(size, Int, "how many rows a page has", default = 5)', "A value the user gives: of a component or of a layer (in its `contract` block, with its type and its sentence), or of an operation (its name and its type).", { arguments: [A, A, S] }),
  operation: k('operation(goTo, "shows that page") { param(page, Int) } in a contract, operation(goTo) { step("set @page to the given @page") } in the body, at the top of an app operation(nextPhase) { … }, or in a platform operation(sha256, "the hash of the text, as 64 hex digits") { param(text, Text) returns(Text) }', "Something the user asks a component to do, at a moment. The contract says its name, its sentence and its params; the body says what it does. One the contract does not list is the component's own. At the top of an app: a private operation, steps that its handlers, endpoints and other operations call and that nothing outside the app sees. In a platform: something it does at once, with its sentence, its params and the type it returns; a sentence names it to use the value.", {
    arguments: [A, S], block: ["param", "returns", "answers", ...BODY], single: ["returns"],
  }),
  examplesWith: k('examplesWith { set(size, 2) } or, in an app, examplesWith { wire(tickets, "services/tickets-api.intent.dsl") }', "What the examples run with besides what they give. In an app: the module that answers each `uses`. In a layer or a component: a param's value for the examples that give none, and for a component also sample records and choices, the state of its host and its slots.", { block: ["wire", "set", "has", "stored", "fill", "record", "choice", "union"] }),
  wire: k('wire(tickets, "services/tickets-api.intent.dsl")', "In an app's `examplesWith`: the module that answers that `uses` in the app's own examples, by the name the `uses` gives it and the module's file.", { arguments: [A, S] }),

  // ---- screens
  screen: k('screen { … } or screen(ticket, "/tickets/{id}") { path(id, Int) … }', "What is on screen. An app with several screens gives each a name and a path.", { arguments: [A, S], block: ["path", ...ELEMENTS] }),
  heading: k('heading("Today")', "A heading.", { arguments: [S] }),
  text: k('text(count), text(left, "{number of @items not @done} left") or text(total, is = "the sum of …")', "Shows a value: the state or derived value of its name, a template, or a sentence.", { arguments: [A], block: FACTS }),
  field: k('field(draft, "New item")', "A field the user types in: it edits the state of its name.", { arguments: [A, S], block: FACTS }),
  button: k('button(add, "Add")', "A button.", { arguments: [A, S], block: FACTS }),
  checkbox: k('checkbox(done, "Done")', "A checkbox: it edits the Bool of its name.", { arguments: [A, S], block: FACTS }),
  select: k('select(filter, "Show") or select(assignee, "Assignee", from = people.name)', "A choice among values: those of the choice of its state, or of a field of a list.", { arguments: [A, S], block: FACTS }),
  progress: k('progress(share, "Solved", is = "the share of …")', "A number shown as progress, 0 to 100.", { arguments: [A, S], block: FACTS }),
  list: k("list(shown, of = Item) { … }", "A row per item, with the elements of a row in its block.", { arguments: [A], block: [...FACTS, ...ELEMENTS] }),
  section: k("section(sidebar, as = sidebar) { … }", "A group of elements.", { arguments: [A], block: [...FACTS, ...ELEMENTS] }),
  use: k("use(pager, Pager) { set(items, sorted) }", "A component on this screen, by the name the app gives it.", { arguments: [A, A], block: ["set", "fill", "visibleWhen", "look"] }),
  fill: k("fill(body) { field(reason, \"Reason\") }", "The app's own elements for a slot of the component.", { arguments: [A], block: ELEMENTS }),
  slot: k('slot(body, "What the dialog asks.")', "A place in a component's screen that the app fills with its own elements.", { arguments: [A, S], block: ELEMENTS }),
  visibleWhen: k('visibleWhen("@shown is empty")', "The element is there only when this holds.", { arguments: [S] }),
  enabledWhen: k('enabledWhen("@draft is not blank")', "The button can be clicked only when this holds.", { arguments: [S] }),
  tone: k('tone(danger) or tone(danger, when = "@stock is below 5")', "What the element's state means: neutral, muted, info, success, warning or danger.", { arguments: [A] }),

  // ---- behaviour
  on: k("on(click, add) { step(\"…\") }", "What happens when the user acts on an element, when the clock ticks, when a screen opens, or when an answer or an event arrives.", { arguments: [A, A], block: BODY, required: [] }),
  step: k('step("increase @count by 1")', "One thing that happens, in a sentence. A text in it stands between single quotes.", { arguments: [S] }),
  if: k('if("@draft is blank") { … }', "The steps in its block happen only when this holds.", { arguments: [S], block: BODY }),
  elseIf: k('elseIf("@count is above 9") { … }', "Right after an `if`: otherwise, when this holds.", { arguments: [S], block: BODY }),
  else: k("else { … }", "Right after an `if`: otherwise.", { block: BODY }),
  forEach: k('forEach(ticket, in = tickets, whose = "@status is @Open") { … }', "The steps in its block happen for every item of the list.", { arguments: [A], block: BODY }),
  answer: k('answer("201 with the new @Ticket")', "What an endpoint answers.", { arguments: [S] }),
  stop: k("stop", "Nothing more happens.", { arguments: [] }),
  always: k('always { see(shown, rows = atMost(5)) }', "What holds after every step: checks of the screen, and sentences over the data.", { block: ["see", "rule"] }),
  rules: k('rules { rule("…") }', "What the reader has to know. `rules(by = ai)` are an LLM's.", { block: ["rule"], required: ["rule"] }),
  beforeEveryRequest: k("beforeEveryRequest { … }", "What a layer does before the api sees a request.", { block: BODY }),
  afterEveryAnswer: k("afterEveryAnswer { … }", "What a layer does to every answer.", { block: BODY }),
  beforeEveryCall: k("beforeEveryCall { … }", "What a client's layer does to every call that goes out.", { block: BODY }),
  provides: k('provides(visible, List(T), "the items on the page that is shown") or, in a layer, provides(caller, Text, "the owner of the key")', "A port in a `contract` block, with its type and its sentence: a value the user of a component can read at any time, or a value a layer hands to the api behind it.", { arguments: [A, A, S] }),
  actsAs: k("actsAs(header = keyHeader, secret = secret, in = keys, owner = owner)", "How a test acts as a caller: the header it sends, and the key that is theirs.", { arguments: [] }),

  // ---- refinement
  override: k("override { button(send, \"Send now\") }", "Replaces one thing of the base: an element, a derived value, a state value, a handler or a component.", { block: ["let", "has", "on", "component", ...ELEMENTS] }),
  addTo: k("addTo(inbox, after = filters) { … }", "Adds elements to a section of the base.", { arguments: [A], block: ELEMENTS }),
  dropElement: k("dropElement(export)", "Leaves an element of the base out.", { arguments: [A] }),
  dropExample: k('dropExample("exporting")', "Leaves an example of the base out.", { arguments: [S] }),
  dropHandler: k("dropHandler(click, export)", "Leaves a handler of the base out.", { arguments: [A, A] }),

  // ---- examples
  example: k('example("adding an item") { … }', "A session that proves the spec: what the user does, and what is there to see.", { arguments: [S], block: STEPS }),
  type: k('type("Milk", into = draft)', "The user types into a field.", { arguments: [S] }),
  click: k("click(add) or click(remove, row = 1)", "The user clicks.", { arguments: [A] }),
  toggle: k("toggle(done, row = 1)", "The user flips a checkbox.", { arguments: [A] }),
  choose: k("choose(Open, in = filter)", "The user chooses a value of a select.", { arguments: [A] }),
  press: k("press(Escape) or press(Escape, in = ask)", "The user presses a key.", { arguments: [A] }),
  open: k('open("/tickets/3")', "The user opens an address.", { arguments: [S] }),
  goBack: k("goBack", "The user goes back.", { arguments: [] }),
  restart: k("restart", "The app starts again: what is `stored` is still there.", { arguments: [] }),
  snapshot: k('snapshot("inbox")', "A picture of the screen, by name.", { arguments: [S] }),
  size: k("size(Compact)", "The host shows the screen at this size.", { arguments: [A] }),
  tick: k("tick or tick(3)", "The clock ticks.", { arguments: [N] }),
  wait: k("wait(30m)", "Time passes.", { arguments: [A] }),
  see: k('see(count, 2), see(add, disabled), see(stock, atLeast(0)), see(shown, rows = 3) or see(title, "Milk", row = 1)', "What is there to see: a value, a state, a number compared, a number of rows or a tone; `row =` names the row, `every =` checks every row of a list.", { arguments: [A, A] }),
  call: k('call(createTicket, subject = "Printer", priority = Urgent), call(solveTicket, as("Ann"), id = 4) or, in a component\'s contract, call(goTo, page = 1)', "A call of an endpoint (or a platform's operation, or in a component's contract an operation) with its params.", { arguments: [A] }),
  given: k('given(key, "") or, in a component\'s contract, given(items, listOf(1, 2, 3))', "In a layer's example: a param's value from here on. In a component's contract example: the param's value in this example, before its first other step.", { arguments: [A, A] }),
  request: k('request(OPTIONS, "/tickets", header(origin, "https://desk.example"))', "A raw request.", { arguments: [A, S] }),
  steer: k("steer(tickets, loseAnswer) or steer(tickets, fail, 2)", `Makes an api misbehave: ${Object.keys(FAULTS).join(", ")}.`, { arguments: [A, A] }),
  steerRandom: k("steerRandom(PickupCode, \"123456\"), steerRandom(shuffle, keeps) or steerRandom(pick, 2)", "The next draws: a type's values, a shuffle's order, a pick.", { arguments: [A, A] }),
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
