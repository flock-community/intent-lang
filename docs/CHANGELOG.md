# Intent — changelog and next candidates

How the language grew, version by version, and what may come next. The reference
(`docs/LANGUAGE.md`) says only what the language is: it is the compiler's prompt, so its history
and this repository's files stay here.

## Next candidates

When a spec needs something the language cannot say yet, the checker reports `NOT_YET`. That is
a candidate for a later version, not a rule. Each should serve many apps, not one. A candidate that
only adds (a new form, a lifted `NOT_YET`) can come at any time; one that would change what a
checked spec means waits for an edition (docs/STABILITY.md). The first candidate is inside the
compiler: read the dsl-lang tree directly, instead of lowering it to the lines the checker was
written against. The others (written before language 2, in the syntax of their time):

- a third level of rows, and trees (a record that holds a list of its own kind: comment threads),
  with a tree or treegrid presentation (ARIA tree; expand and collapse);
- `row state` for view-only fields of a row (a per-row draft that is not stored with the row);
- a reference to a row inside a row (it needs both keys: a path type, or a globally unique key);
- reverse navigation (`@ticket's @comments`): `the @comments whose @ticket is @id` says it now;
- `for each` over a chain (`for each @tag in @ticket's @tags`); an optional list spelled with
  `or nothing` (`(List T) or nothing`, or, in an edition, `List T or nothing` itself: it reads as a
  list of `T or nothing` in language 1, and `Maybe List T` is the optional list);
- `clock` in styled apps;
- restyling a bundle component's elements from the app;
- type parameters and slots, so a component can render the app's own rows;
- a checker warning for templates whose hole can be empty (`"{date} · {location}"` showing ` · `);
- liveness over changes ("a pending expense is eventually decided"): it needs fairness and
  unbounded runs, which random bounded sessions cannot check honestly;
- `…, unless it is removed` on a frozen row, if specs ask for a row rule that allows removal;
- random sessions that try every way to touch a frozen row also through fields in rows whose key is
  not the record's key (the poke matches a row on screen by its key);
- UUIDs and ULIDs as types (an opaque id is `Text of 22 letters and digits` now); weighted choices
  (`choice Prize: Car 1 | Nothing 99`) and other distributions; `secret` types (constant-time
  comparison, kept out of logs); an attempt limit as a layer (`std.http.limit`), the honest answer to
  `GUESSABLE`; a draw in a loop inside a loop; `Int` ranges above 2^32 values;
- explicit layout sizes (`look` is still words; a closed size vocabulary next to them is 1.x,
  replacing them would be `language 2`);
- Kotlin as a second target for apis (a terminal renderer of the same screens is a host since 1.1:
  `intent run --terminal`) (a target is a module and must pass the same examples, STABILITY.md §7);
- from held-out round 4 (runs/r1-held-out-4/report.md), each a 1.x addition: a rule for some roles
  only (G8: a deadline for patients, not the desk: `no one may call @cancel when … unless the caller is
  a @Desk`, which needs `@now` in a condition and an exception by role in the access plan); viewport
  breakpoints for `sizes` (G9: `sizes Compact below 640px | Standard`, the host's choice now); next in
  turn, wrapping (G10: `the one after @x in @xs, from the first after the last`); a date input (a
  `field` that edits a `Date`, read with `Fmt.parseDate`); `enabled when` on a checkbox (the harness's
  checkbox has no disabled state yet, on either target); comparing a `ref` with the caller (a `ref
  Person` whose key is the key layer's owner); frozen but deletable (`…, unless it is removed`, below);
  grants with several roles per person (G11: `roles: List Role` in one grant). An alphabet without
  0/O/1/I/L is already `Text of 6 from "23456789ABCDEFGHJKMNPQRSTUVWXYZ"`;
- access beyond v70 (`docs/design/v1-access.md`, "Not in v1"): field-level access (which fields of an
  answer a caller may see or change), lists filtered by access, role hierarchies, a server-side hold
  until approved, tenants and bearer tokens (a token layer that `provides caller`), `@now` in a
  condition, a `hidden` rule that answers 404 instead of 403, a per-endpoint `audited` line for
  sensitive reads, a generated `GET /access` a screen asks what its user may do, `override access` in
  a refinement, and a screen that uses an api both `through std.actions` and `through
  std.http.sendKey` (one `through` per `uses` so far).

## Changelog

Versions v1–v73 are the development history before the first stable version: specs said
`language vNN`, and any version could change what a spec meant. Language 1 (and 1.1) was the first
stable version, in a syntax of its own; language 2 was the same language written in dsl-lang;
language 3, in which every module is known by its contract, replaced it and is the only one the
compiler reads. docs/STABILITY.md is the promise. Entries below 3 show the forms of their time.

- 3 — **the language is language 3: every module that others use is known by its contract.** Step 3
  of docs/design/modules.md is done; this entry is its seventh and last slice, and it gives the
  result of the six entries below its number. A new language replaces language 2, with no backwards
  compatibility and no converter (docs/design/modules.md, "Decided", point 1). Every spec says
  `language(3)`.
  **What changed since language 2** (each row is one of the slices below, where the codes and the
  converted specs are listed):

  | Language 2 | Language 3 |
  |---|---|
  | `language(2)` | `language(3)`. Language 2 is not read, and nothing converts a spec. |
  | A component with behaviour: `param(size, default = 5)` at its top; the app reads and sets its state (`set @pager.page to 1`, `set @toast.message to '…'`) and handles its elements (`on(click, pager.next)`) | It starts with a `contract { … }` block: `param(size, Int, "how many rows a page has", default = 5)`, `provides`, `operation`, `event`, `screen { … }`. The app calls an operation (`call @pager.goTo with page = 1`), reads what is provided and reacts to events; everything else is `SEALED`. Without a contract: `NO_CONTRACT`. (Sealed components.) |
  | A component's examples in its body | In its contract, over its ports and listed elements only: `given`, `call(op, p = v)`, `see` of a provided value or an event; `always` there too. The compiler writes the host app they run in (`intent expand <spec> --host <Component>`), and `CONTRACT_UNPROVEN` names a port no example reaches. (A contract's own examples.) |
  | `uses(api, as = alias) { testedWith("file") }` | `uses(api, as = alias)` and, at the top of the app, `examplesWith { wire(alias, "file") }`. `testedWith` is `SYNTAX` with the line to write. (`wire` and platforms.) |
  | `platform(std.crypto) { function(sha256, Text, text = Text) }` | A platform is a contract: `operation(sha256, "…") { param(text, Text) returns(Text) }`. `function` is `SYNTAX` with the operation to write. (`wire` and platforms.) |
  | A service that declares its endpoints itself, with method, path and steps in one block; `event(name, Type)` at the top | A `contract { … }` block first: every endpoint's signature and every event, each with a sentence. The steps follow in `endpoint(name) { … }`. (Contracts of services and layers.) |
  | An `endpoint` or `event` of a contract without a sentence | The sentence is required, as the last value. A changed sentence alone is a patch. (Contracts of services and layers.) |
  | A layer's `param` and `provides` at its top | In the layer's `contract { … }` block, each with its type and a sentence. (Contracts of services and layers.) |
  | A rule that handlers refer to in prose (`rule("Moving to the next @phase: …")`) | A private operation: `operation(nextPhase) { … }` at the top of the app, called with `step("call @nextPhase")`. (Contracts of services and layers.) |
  | A component's contract only inside the component | Also in a file of its own (`contract(std.pager, of = T) { … }`), named by `implements(std.pager)` as the component's first line; several libraries may implement it, and its examples are the tests of each. `intent show` prints a module's contract. (A component's contract in a file of its own.) |
  | The registry counts every state value, derived value and element of a component | It counts the contract: ports, listed elements and slots, `always` checks, examples. What is behind it may change in a patch. (Sealed components; a contract's own examples.) |
  | Two targets, Elm and TypeScript | TypeScript is the one target; Kotlin for apis is planned. (The targets.) |

  Unchanged: screens, state, sentences, `always`, an app's own examples, a service's contract in a
  file of its own with `implements`, `on(answer, …)`, `on(event, …)`, refinement, `access`, jobs.
  **The number.** `language(2)`, or any other number, is one `LANGUAGE` error on that line and no
  other error for that spec (it was `SYNTAX`, next to whatever else the spec had): the compiler
  reads language 3; language 2 is no longer read and nothing converts a spec; and, for a language 1
  or 2 spec, the three forms it most likely still has, each with its new form (a component's
  `contract` block, `examplesWith { wire(…) }` for `testedWith`, a service's `contract` block). A spec
  without the line is `SYNTAX`, as before. A spec that names a spec of another language (an import,
  a contract, a base, a downloaded version) gets one `LANGUAGE` error on the line that names it.
  `intent publish` refuses a spec that does not say its language.
  **Removed from the compiler,** because it only read or marked older forms: the marks of what a
  spec needed above the first stable language (`since`, the minimum `1.1` in the canonical spec's
  language line: the canonical spec now always says `language 3`), the older word `use` for a layer
  in the compiler's own lines, and `sizes` written in lower case. The errors that show the new form
  for a removed word stay (`testedWith`, `function`, a `param` outside a contract block, an endpoint's
  method and path outside the block, an example in a component's body, …), and so do the `SPELLING`
  warnings: they are how docs/STABILITY.md lets a spelling go.
  **The registry.** Every entry of `index.json` records the language its text is written in
  (`"language": 2` on the 17 existing entries, also where their text is in forms nobody reads any
  more; published versions never change and stay on disk). A version of another language is never
  picked: a requirement that only such versions meet is one problem that names them and the newest
  version of that bundle in language 3, and `intent install` then leaves `intent.lock` as it was
  (it used to write a lock without the pins). A lock or a `.intent/deps` file from before gives the
  same message as a `LANGUAGE` error. **A change of language is a major version:** the rule is new
  in `nextVersion` (a version whose last release is in another language is major, whatever its
  names), because without it six of the nine bundles would have been patch releases of text no
  language 2 compiler reads. Published again, each for that reason ("the language changed"):
  `std.pager` 2.0.0, `std.list` 3.0.0, `std.feedback` 3.0.0, `std.text` 2.0.0, `ui.admin` 2.0.0,
  `support.tickets` 2.0.0, `support.ticketsApi` 3.0.0, `support.helpdesk` 2.0.0, `ui.paging` 2.0.0,
  each requiring the language 3 versions of what it imports. (Without the rule: `std.text` 1.1.0 for
  its new type `Token`, `ui.admin` and `support.tickets` 2.0.0 for a changed demo example, the other
  six a patch.) **`examples/consumer`** requires `support.helpdesk 2.0`; `desk.intent.dsl` changed
  only its language line (its override and its example were already forms language 3 reads); its
  lock is new (six bundles, `.intent/deps/…` paths, the override's fingerprint). It did not check
  before this entry (its lock was from v29); `tests/registry.test.ts` now installs and checks it in
  a copy, and compares the lock.
  **The checker, new:** an example that pins an access rule by its line
  (``see(`audit[2]`.rules, "[\"apps/api/payouts-api.intent.dsl:98\"]")``) and names a line of the
  spec that is no rule of its `access` block (nor its key layer's line) is a `STEP` error on the
  example's line, and the message lists the rules with their lines. Until now only a build found
  that (the fix after `runs/m3d-contracts-sonnet`, below). A pin that lands on another rule's line
  is still only found by a build. `tests/access.test.ts`, `tests/checker/load/access.intent.dsl`.
  **`Table` and `Dialog` of `apps/44-team`** have examples in their contracts (a row for each record
  and their count; the question as the title, over what the app puts in the slots), with
  `examplesWith` for sample rows and what fills the slots; their hosts are in the harness snapshot.
  **The model pin** is `claude-sonnet-5-5` (it was `claude-opus-5-5`): `intent.lock`, the default in
  `compiler/config.ts`, a price row in `compiler/providers/anthropic.ts`, README.md
  (docs/design/modules.md, "Decided", point 7). Nothing recorded is keyed by the model: recordings
  are keyed by the prompt, and the build cache (`.intent/cache`, not in the repository) holds the pin
  in its key, so every cached build is built anew. The rounds in README.md and `runs/` were measured
  on the models named there and stay as they are.
  **Documents.** docs/STABILITY.md is rewritten for language 3 (what is promised to the user of a
  module is its contract; the one break is said in its status). The reference lost the paragraph
  about "the lowest language version a spec needs" and says what the language line is; README.md's
  passage about layers says the form there is (`behind(cors, std.http.cors) { … }`), and its history
  moved to v21 below. The skill has a table for someone who holds a language 2 spec (§7).
  **Tests that pinned the old forms, converted:** `tests/diagnostics.test.ts` (another number: one
  `LANGUAGE` error and nothing else, for `2`, `1`, `1.2`, `v1`, `4`), `tests/quality.test.ts` (a spec
  of another language is judged by no rule; it asserted `NO_ACCESS` next to the `SYNTAX`),
  `tests/dsl.test.ts` (the registry's language 2 files give exactly that one error; the message's
  text), `tests/registry.test.ts` (entries have a language; the rule for a change of language;
  resolution; the repository's own registry; the consumer), `tests/swap.test.ts` (the newest
  `std.list` and `ui.paging` are language 3 and require `std.pager` in language 3), and every spec
  text inside tests. Harness snapshot: 1453 → 1483 entries; 30 new (the hosts of `Table` and
  `Dialog`: 2 texts, 24 generated files, 4 prompts); 188 different: all 184 prompts (the reference
  and the language line) and the 4 host texts of `lib/` (their language line); no generated file of
  an existing spec changed. `intent.lock`: `@language 3` with the reference's new hash, `@model`,
  and the hashes of the `lib/` files (their language line).
  **Not measured with a model.** The first round on the new pin and the hosts of `Table` and
  `Dialog`: `intent converge` on the baseline apps of step 0 (docs/design/modules.md), and
  `intent build apps/44-team.intent.dsl`. **Not in language 3** (the plan's next step, systems):
  `system`, `runs`, `at`; a `contract { param }` block on a screen app or a job; `provides` on a
  service's contract.

- 2, a component's contract in a file of its own, a second implementation, `intent show` — **a
  contract that several libraries can implement** (step 3 of docs/design/modules.md, its sixth slice).
  The spec line stays `language(2)`; no existing spec changes its meaning.
  **The contract.** `contract(std.pager, of = T) { purpose(…) language(2) param(…) provides(…)
  operation(goTo, "…") { param(page, Int) } screen { … } always { … } example("…") { … } }` holds, at
  the top of its file, exactly what a component's `contract` block holds, and the records and choices
  its ports name. It lives where a service's contract lives, is found and locked like one, and is never
  imported (`BAD_BINDING`). A contract of its own is of one kind: a component's ports (`param`,
  `provides`, `operation`, `screen`) or a service's (`endpoint`); `event`, `always` and examples stand in
  either; the line that does not belong is `SYNTAX`, and so is `of =` on a service's contract.
  **`implements(area.name)`** as the first line of a behaviour component takes the place of its
  `contract` block. One contract per component: both is `DUPLICATE`, neither is `NO_CONTRACT` (its
  message now names both ways). The component has the contract's type parameters, by the same names
  (`CONTRACT`). The loader reads the contract once, puts it where the block would stand, and checks the
  body as the parser checks it against a block: what the body leaves out is the existing `CONTRACT`
  error, at the `implements` line, with the contract's file and line; `SEALED`, the generated host
  (`intent expand <bundle> --host Pager`), `CONTRACT_UNPROVEN` (now said in the contract's file) and the
  source map hold unchanged, and a host's example leads to its own line in the contract's file. A body
  that does not keep its contract does not run the contract's examples. On its own a contract is
  checked for its form and for the params its examples give and the operations they call; `examplesWith`
  stays in the component.
  **Converted:** `Pager`. Its contract is `lib/std/pager.intent.dsl`, word for word; `lib/std/list.intent.dsl`
  keeps the body under `implements(std.pager)`. No app that uses `Pager` changed; their expansions differ
  only in the notes that say which line of `lib/std/list.intent.dsl` a line came from (the body moved
  up), and no generated file changed. `Toast`, `Stepper`, `Table` and `Dialog` keep their blocks.
  **A second implementation:** `lib/ui/paging.intent.dsl` (`ui.paging`) holds another `Pager` that
  implements `std.pager`: it keeps the position of the first row shown, not a page number, and lays out
  previous, the page info and next in one row. `tests/swap.test.ts`: `lib/std/list.demo.intent.dsl`
  checks as it is and with `import(ui.paging)` in the place of `import(std.list)`; both hosts have the
  same elements, handlers and examples; the six examples pass on a stand-in build of the second body;
  a body without a provided value or an operation fails at its own line; importing both libraries is the
  `DUPLICATE` it was, until one is renamed.
  **The registry.** A component's contract publishes as a bundle of its own (its ports, listed elements,
  type parameters and `always` checks are its surface, its examples its proof); a bundle that implements
  it requires it and has the surface its block gave, plus `implements Pager: std.pager`. Published:
  `std.pager` 1.0.0 (first release), `std.list` 2.3.0 (minor: that one line added, nothing removed, the
  same example fingerprints), `ui.paging` 1.0.0 (first release, requires `std.pager` 1.0.0).
  **`intent show <bundle name or file>`** (`compiler/show.ts`) prints a module's contract, never its
  body: for a library each module (a sealed component with its `contract` block, or the contract it
  implements with a line that says so; a look; a layer's block; a platform's operations; a contract
  whole) and its types; for an app its contract (a service's block and the types it names, a screen's
  elements by kind and name, a job's state), what it implements, imports, uses (with `only` and
  `through`) and runs behind, and the data it starts with. The name is found as an import finds it.
  `tests/show.test.ts` pins `std.list`, a service with rows, a layer and a platform (`tests/show/`).
  There is no `intent seal` command, and no document mentioned one.
  **Tests that pinned the old form, converted:** `tests/hosts.test.ts` (the lines of `Pager`'s contract
  are now lines of `lib/std/pager.intent.dsl`; the host holds `implements(std.pager)`). New: the errors
  on their lines in `tests/dsl/` (five files) and their messages in `tests/dsl.test.ts`. Harness
  snapshot: 1438 → 1453 entries; 15 new (the host of `ui.paging`'s `Pager`: its text, 12 generated
  files, 2 prompts), 169 different (all 168 prompts, which hold the reference, and the text of
  `std.list`'s host of `Pager`); no generated file of an existing spec changed. Not measured with a
  model: the two hosts build with `intent build lib/std/list.intent.dsl` and
  `intent build lib/ui/paging.intent.dsl`.
- 2, fixes after measuring the slice below (`runs/m3d-contracts-sonnet`, then
  `runs/m3d-contracts-sonnet-fixed`) — **a platform's own code answers in a build's tests.** The
  platform `intent.tools` runs the compiler's parser, and that parser needs `Math.random` to load and
  to work; a build's tests refuse an app's own randomness (`runtime/ts/norandom.ts`), so every build of
  `apps/api/specs-api.intent.dsl` crashed. The guard now keeps the host's function, and a platform takes
  it for its own code only (`runtime/ts/hostrandom.ts`: while its modules load, and inside its calls);
  the app still gets the refusal. `tests/platforms.test.ts` makes every platform call again under the
  guard: the same answers, and the guard is on afterwards (22 checks). **An example that pinned a spec
  line:** `apps/api/payouts-api.intent.dsl` sees which access rule decided by its line, and the
  `contract` block had moved that rule from line 59 to 98; the example says 98. Measured on Sonnet,
  three builds each: Pomodoro 3 of 3, NoticesApi 3 of 3, and after the fixes PayoutsApi 3 of 3 and
  SpecsApi 3 of 3 (0 of 3 each before), all at the first try and the same app in every build.
- 2, contracts of services and layers, private operations — **every module that others call is known
  by a contract, and every port has a sentence** (step 3 of docs/design/modules.md, its fifth slice;
  `docs/design/language-3.md`, "Modules and contracts"). The spec line stays `language(2)`. What specs
  mean is as it was; the generated files are as they were except the spec lines they name (below).
  **A sentence on every endpoint and event of a contract:** `endpoint(createTicket, POST, "/tickets",
  "makes a ticket and announces it") { … }`, `event(ticketCreated, Ticket, "a ticket was created, by
  anyone")`: the last positional value, required (`SYNTAX`, with the line to write). `path`, `query`,
  `body` and `answers` keep their comments. The 15 contracts of `lib/` have them (57 endpoints, 11
  events; a comment that said what an event means became its sentence, word for word). The sentence is
  printed with the contract (`intent expand`, the prompt, the notes of a `uses`), kept in the registry
  as `docs` beside the surface, and is no part of the surface: a changed sentence alone is a patch, a
  new endpoint or event a minor version. No generated file carries it. **A service starts with its
  contract:** an api app that declares its own endpoints writes them in a `contract { … }` block, its
  first block after `purpose`, `language`, `profile` and the imports (events and endpoint signatures,
  each with its sentence), and the steps in `endpoint(name) { … }` blocks after it: the form an app
  with `implements(area.contract)` already had for its bodies. A module has one contract, the block or
  `implements`, not both (`DUPLICATE`). New errors, each with the line to write: an endpoint with its
  method and path outside the block, and an event outside it (`SYNTAX`); a step inside the block's
  endpoint, an endpoint there without method and path, anything else in the block, and a block that
  is not the first (`SYNTAX`); a body the block does not list, a block endpoint without a body, a
  param or an answer in a body, and an `endpoint(name)` in an app without any contract (`CONTRACT`);
  a block in an app that is no service (`BAD_BINDING`). In an app that implements a contract of
  another file, a method and path written again is `CONTRACT` also when they match. `everyEndpoint`,
  `access`, `behind` and `effect` stand where they stood. The canonical spec (`intent expand`, the
  prompt) of every service, also one that implements a contract, now shows the contract block first
  and the bodies by name. Converted: 7 apps (24 endpoints, 1 event), with the test specs. **A layer's
  ports stand in a `contract` block,** after its header lines and the records they need:
  `param(keys, List(ApiKey), "the keys that may call, and who each belongs to")`, `param(keyHeader,
  Text, "the header that carries the key", default = "x-api-key")`, `provides(caller, Text, "the owner
  of the key")`, each with its type and its sentence (the comment it had, word for word). Outside the
  block, or without the sentence, they are `SYNTAX` with the line to write. Converted: the 4 layers
  that have ports (`std.http.apiKey`, `std.http.cors`, `std.http.sendKey`, `std.actions`;
  `std.http.secure` has none and no block). **Private operations in an app:** `operation(name) { … }`
  at the top of an app (a screen, a job or a service) holds steps that its handlers, endpoints,
  recurring work and other operations call with `step("call @name")` or `call @name with p = …`; a
  param is what the steps name as "the given @p". The steps are expanded where they are called, so
  the canonical spec and every build see them there, and the operation is in no build by itself.
  `CYCLE` for operations that call each other in a circle, `SEALED` for a component that calls one,
  `UNUSED` (a warning) for one that nothing calls, `DUPLICATE` for a name used twice, and the errors a
  component's operation has for a call (`BAD_BINDING`, `UNKNOWN_NAME`, `STEP`). The pomodoro's rule
  "Moving to the next @phase: …" is now `operation(nextPhase)`, called by `on(tick)` and
  `on(click, skip)`: the one app whose expanded behaviour text changed on purpose (its examples are
  as they were). **Generated files:** only the spec lines they name moved (`file:line` in `spec.ts`,
  `layers.ts`, `accessPlan.ts`, and `"line"` in `changes.json`) in the 7 converted services; every
  prompt changed (the reference is part of it). **A test that checked nothing:**
  `tests/platforms.test.ts` looked for platforms with a pattern of the form before dsl-lang and ran 0
  checks; it runs every platform's examples again (14 checks). The sample specs in the examples of
  `intent.tools`, and of `apps/api/specs-api.intent.dsl` which sends the same ones, are dsl-lang now,
  and the platform's implementation reads a spec's kind and name with the compiler's parser.
- 2, `wire` and platforms — **what a module's examples run with stands in `examplesWith`, and a
  platform is a contract whose operations say that they are done at once** (step 3 of
  docs/design/modules.md, its fourth slice; `docs/design/language-3.md`, "At once, or later", the
  platform under "Writing a contract", and "What a module's examples run with"). The spec line stays
  `language(2)`. Two changes of words: what specs mean, and every generated file, are as they were.
  **`wire`:** `uses(support.ticketsApi, as = tickets) { testedWith("apps/api/tickets-api.intent.dsl") }`
  is now `uses(support.ticketsApi, as = tickets)` and, at the top of the app (a screen or a job),
  `examplesWith { wire(tickets, "apps/api/tickets-api.intent.dsl") }`: the module that answers that
  `uses` in the app's own examples, by the name the `uses` gives it. It means what `testedWith`
  meant: a real module that implements the contract, fresh for every example, in the example's time
  and chance. The block of `uses` holds only `through(…)`; `uses` without a block and with `only =`
  are as before. `examplesWith` at the top of an app is new there and holds only `wire` lines so far
  (`set`, `has` and the rest are `NOT_YET` there); in a layer and in a component it is what it was,
  and a `wire` there is `SYNTAX`. **`testedWith` is removed:** writing it is `SYNTAX` with the line
  to write instead, in the spec's own names (`examplesWith { wire(tickets, "…") }`). **Codes** (none
  new): `UNKNOWN_NAME` for a `wire` whose name no `uses` gives (with the names there are) and for a
  file that is not there; `DUPLICATE` for two `wire` lines for one `uses`, and for a second
  `examplesWith` block; `SYNTAX` for a `wire` that is not a name and a file; `PROVIDER` as before
  (the module has errors, or does not implement the contract), now on the `wire` line; `STEP` as
  before for an example that calls or steers a `uses` no `wire` answers, with the `wire` line to add.
  **A platform is a contract:** `function(sha256, Text, text = Text)` is now
  `operation(sha256, "the hash of the text, as 64 lower-case hex digits") { param(text, Text)
  returns(Text) }`. The sentence is required. `returns(Type)` is the new word for an operation that
  is done at once and gives a value; it stands in a platform's operations only (on a component's
  operation it is still `NOT_YET`). An operation of a platform without `returns`, or with `answers`,
  is `NOT_YET`. How a sentence uses it (`"the @sha256 of the given @source"`), a platform's examples
  (`call(sha256, text = "abc")`, then `see(sha256, "ba78…")`, `see(check.ok, true)`,
  `see(check.problems, rows = 0)`) and the declarations a build gets are unchanged: the comment that
  was a function's note is now the operation's sentence, word for word, and it is what the generated
  declaration says. **`function` is removed:** writing it is `SYNTAX` with the operation to write
  instead, from its own name, params and type. **`uses` of a platform** is `BAD_BINDING` with its
  own message (a platform is imported, not used: its operations are done at once, in the app's own
  build; `uses` names a contract whose operations answer later). It was `BAD_BINDING` "is not a
  contract" before. **Keywords:** `wire` is new; `testedWith` and `function` are gone (110 keywords);
  `returns` may stand once in an `operation`. **Converted:** 31 `testedWith` lines in 28 specs (17
  apps, 11 checker fixtures) and two specs inside tests; the two platforms (`std.crypto`,
  `intent.tools`); the excerpts of the reference, the guide and the skill. **Tests:**
  `tests/checker/load/wire.intent.dsl`, `tests/checker/load/platform-used.intent.dsl`,
  `tests/dsl/wire.intent.dsl`, `tests/dsl/platform.intent.dsl` (every error on its line), and the
  messages in `tests/dsl.test.ts`; `tests/checker/load/provider.intent.dsl` expects `PROVIDER` on
  the `wire` lines. The harness snapshot: 1438 entries, 169 differ, all of them prompts (168 build
  prompts, which hold the reference, and for 17 apps the spec's own text; one stage prompt of an app
  that wires a service); no generated file changed. `intent.lock`: the language pin, `std.crypto`
  and `intent.tools`. Nothing published changed, so the registry is as it was. **Not in this
  slice:** `set` and `has` in an app's `examplesWith` (params and sample state of an app), an
  operation of a platform that gives nothing back or answers later, a platform's types checked
  against its records, and the check that a contract named by `uses` has only operations that answer
  later (true by construction: an HTTP contract has endpoints).
- 2, `std.list` 2.2.0 — **the Pager never shows a page before the first.** `goTo` with a number
  below 1 left `current` at that number ("Page 0 of 2"): the body said "the smaller of @page and
  @pageCount". It now says "@page, but at least 1 and at most @pageCount", the contract's sentences
  say so, and a sixth example in the contract holds it. The first real builds of the hosts of
  `Pager` and `Toast` (`claude-sonnet-5-5`) passed their examples at the first try, and the twin
  behaved the same in 24 sessions each.
- 2, a contract's own examples — **a component proves itself in its contract, and the compiler
  writes the host that runs the proof** (step 3 of docs/design/modules.md, its third slice;
  `docs/design/language-3.md`, "Examples of a contract"). The spec line stays `language(2)`. **The
  language:** inside a component's `contract { … }`, after the ports and the `screen` list, stand
  `always { see(visible, rows = atMost(size)) }` and `example("…") { … }`. Their steps:
  `given(param, value)` (before the first other step), `call(operation, p = value)`, `see` of a
  provided value (`see(current, 1)`, `see(visible, rows = 2)`, `see(visible, rows = atMost(size))`,
  `see(visible, listOf(1, 2))`, `see(current, atMost(size))`, a field in a row of a provided list of
  records), `see` of an event (`see(pageChanged, 2)`, `see(noted.body.title, "first")`,
  `see(pageChanged, absent)`), and the listed elements by their own names, as in any example. They
  name the contract's ports and listed elements only. `example` in the body of a behaviour component
  is an error that says where it goes; `examplesWith { … }` stays for sample records, host state,
  `fill`, and `set(param, value)` as the value for the examples that give none. A type parameter is
  told by the givens (`listOf(1, 2, 3)` makes `T` an `Int`) or by `examplesWith`. **Codes:**
  `GIVEN_FIRST` (new: a `given` after another step); `SEALED` for a body's own name in a contract's
  example, a param in `see`, an operation in `see`, a call of a private operation; `UNKNOWN_NAME`
  (no such param, operation, port, field of what an event carried); `BAD_BINDING` (a param with no
  given, no `set` in `examplesWith` and no default, on the example; a call that leaves out a param);
  `DUPLICATE` (a param given twice, two examples of one name, a provided value or event named like a
  listed element once the contract has examples); `TYPE` (a list param given something else; a field
  of an event that carries a plain value); `STEP` (a port used in a way it does not have: a click on
  a provided value, `rows` of a text, `hidden` of a provided value, an event that carries a record
  seen whole); `SYNTAX` (`always` without an example; an `always` check that lists rows);
  `NOT_YET` for `rule("…")` in a contract's `always`, examples that disagree on a type parameter, a
  given for a param `examplesWith` sets to a state value, a given list for a param that is not
  `List(T)`, records in a given list, a list or record as an argument of `call`, an event that
  carries a list or a `Maybe`, `rows = param` without `atMost`/`atLeast`. **Quality:**
  `CONTRACT_UNPROVEN` in std.quality (a hint): a port no contract example reaches (an operation
  never called, a provided value or event never seen, a listed element never named), and a bundle's
  component whose contract has no example. It is the one rule that judges a bundle (a rule says so
  with `bundles: true`); an app's own component is judged once its contract has an example.
  **The host** (`compiler/hosts.ts`) is generated from the contract and its examples: the bundle's
  lines as they are, then a state value per given param bound in one `use` (the first example's
  givens are the starting values; each further distinct set is a button `given<n>` whose handler
  sets them, and the example's leading givens become one click on it), a record `<Component>T` with
  one field `value` for a list of plain values given to `List(T)`, a button per distinct call whose
  handler is `call @it.op with p = v`, a text or a list per provided value (a count next to a list
  that `always` compares with a given param), per event a `Maybe(T)` state set by
  `on(event, it.name)` and an element shown when there is one, and the contract's `always` on those
  elements. No harness feature was added: the host is an ordinary app. Its lines are the bundle's:
  `loadHost` gives the app that is built with every line mapped to the port, the call, the given or
  the example step it stands for, and the bundle as its source, so `sourcemap.json`, checker
  messages (prefixed `(examples of Pager)`) and example failures lead into the bundle. A contract
  whose examples have a static error gets no host (the error is on its own line). Hosts are built
  for a bundle's components, and now also for an app's own components with contract examples
  (checked with the app; `intent build <app>` builds them after the app). **Tools:** `intent expand
  <spec> --host <Component>` prints the host as a spec; `intent build <bundle>` writes it to
  `<out>/<Component>Examples.intent.dsl` and builds it. (The bundle build loaded the host without
  reading it as the compiler's own lines and so stopped with `LANGUAGE`; it reads it now.)
  `stepText` prints `rows = atMost(param)` with the param's name (it printed `NaN`). **Registry:**
  a contract's `always` checks are part of a bundle's surface (`always Pager: …`), and its examples
  are the fingerprints a version is computed from, as the body's examples were. **Converted:**
  `Stepper` (`ui.controls`: its example moved into the contract and sees `value`), the `Counter` of
  `tests/checker/notyet`; `Table` and `Dialog` of `apps/44-team` had no examples and are proven by
  the app's. **New examples:** `Pager` (the first page; next and previous stop at the ends; never
  past the last page; `goTo` beyond the last page; an empty list has one page; `always`: the page
  never shows more than `size` rows) and `Toast` (shows until dismissed; another message replaces
  it; an empty message shows no toast). `std.list` and `std.feedback` are published as 2.1.0 (new
  examples, and for `std.list` the new `always`). **Tests:** `tests/hosts.test.ts` (the host of
  Pager as text; its lines; a stand-in build of the host on which the five examples pass, a planted
  bug caught by "goTo beyond the last page" on its own line in the bundle, random sessions; Toast,
  Stepper, events), `tests/checker/contract-examples.intent.dsl` (every error on its line),
  `tests/checker/load/contract-hosts.intent.dsl` (hosts with events, records, `examplesWith` next to
  givens; a host's own finding on the example's line). The harness snapshot now also holds the hosts
  of `std.list`, `std.feedback` and `ui.controls` (the host text and everything generated for it):
  1393 → 1438 entries; the 45 new ones are the hosts, and the 163 that differ are prompts (they hold
  the reference, and for apps that import `std.list` or `std.feedback` the bundle's line numbers in
  the expanded spec); no generated file of an existing spec changed. **Not in this slice:** a
  `given` after the first other step (a param that changes during an example), operations that give
  a value back, a host per implementation of one contract (there is one body per contract so far),
  and `CONTRACT_UNPROVEN` per edge of a port's sentence.
- 2, sealed components — **a behaviour component is known by its contract** (step 3 of
  docs/design/modules.md, slice 3a; docs/design/language-3.md is the chapter it comes from). This
  changes what a checked spec means, without a new `language(…)` line: it is the first slice of
  the language that replaces language 2 (docs/design/modules.md, step 3), not an addition under
  docs/STABILITY.md. Every spec of this repository is converted, and a spec that reaches into a
  component is now an error that says what to write. A component with state, a screen or handlers starts with a `contract { … }` block:
  `param(name, Type, "sentence", default = …)` (what its user gives), `provides(name, Type,
  "sentence")` (what its user reads: `@pager.visible`), `operation(name, "sentence") { param(p,
  Type) }` (what its user asks for: `step("call @pager.goTo with page = 1")`), `event(name, Type,
  "sentence")` (what it announces: `on(event, pager.pageChanged) { … "its body" … }`) and `screen {
  button(next) … slot(body) }` (the elements examples may drive, and the slots a `use` may fill).
  The body keeps the contract: a state or derived value for every `provides`, one `operation(name)
  { … }` block per operation (its steps read "the given @p"), the listed elements with their kinds.
  An `operation(name) { … }` the contract does not list is the component's own, called by its own
  steps. `publish @event with <value>` is a step of the component; after it only `publish` steps
  follow. **New keyword:** `operation`; `contract`, `param`, `provides`, `event` and `screen` also
  stand in a component's contract. **New codes:** `NO_CONTRACT` (behaviour without a contract),
  `CONTRACT` for a component (the body does not keep its contract), `SEALED` (something outside
  reaches past the contract: a state or derived value in a sentence, a hole, `is =`, `visibleWhen`,
  `enabledWhen`, or as what a step sets; a handler on a component's element; an example on an
  element the contract does not list; a fill of a slot it does not list; a call of a private
  operation; a refinement's `override`, `addTo`, `dropElement` or `dropHandler` inside a
  component), `PUBLISH_LAST`, `CYCLE` (a call that leads back to itself through operations and
  event handlers); a `param` outside the contract is `SYNTAX` and says where it goes; `returns` and
  `answers` in a component's operation are `NOT_YET`. **Expansion:** components are still inlined.
  A call is replaced by the operation's steps, with the call's values in the place of "the given
  @p" (in parentheses unless a text, a number or a single name); a `publish` is replaced by the
  app's handler of that event, with the published value in the place of "its body", or dropped
  when nobody listens. So `intent expand` of an app reads as before, apart from wording, and the
  expanded spec has no contract, call or publish left. **Registry:** the surface of a sealed
  component is its contract (`takes`, `provides`, `operation`, `event`, `element` with its kind,
  `slot`), so what is inside may change in a patch; `intent publish` records, for an import that
  the lock does not pin to a version, the registry's latest version of it. **Converted:** `Pager`
  (`std.list`: `goTo(page)`, provides `visible` and `current`), `Toast` (`std.feedback`:
  `show(message)`), `Stepper` (`ui.controls`: provides `value`), `Table` and `Dialog` of
  `apps/44-team`, and the nine specs that set `@pager.page` or `@toast.message` (they call `goTo`
  and `show`; a step that did two things is two steps). `std.list` and `std.feedback` are
  published as 2.0.0. **Not in this slice** (next): `always` and `example` in a contract, the
  example steps `given`, `call(op, …)`, `see` of a provided value or an event, operations that
  give a value back, and sealing the rows of a component's own list.
- 2, the targets — **the Elm target is removed.** The language does not change, and no spec
  changes. TypeScript is the one target now, for screens, apis and jobs; Kotlin for apis comes
  next (docs/design/modules.md, "Decided", point 4). `--target`, `--targets` and the `targets`
  option take `ts` only, and `elm` there is an error. Gone are `compiler/targets/elm.ts`,
  `runtime/elm/`, the `elm` package and the tests that compared the two targets. What those
  tests held for TypeScript stays: `tests/fmt.test.ts` holds `Fmt`'s values (it was
  `tests/fmt-parity`), `tests/random.test.ts` holds the draw vectors by their digest, and
  `tests/answers-parity.test.ts` holds the wordings of a call's answers. The target interface
  and the registry stay as they are, and `intent converge` still compares targets when it is
  given several. Names that Elm reserves are still mangled, so the names a build writes do not
  change. The reference lost three sentences about Elm, so every prompt is new and `intent.lock`
  pins the new hash. With one target, a screen no longer has the check between targets; the
  twin build stays. The results in README.md and in `runs/` were measured with both targets and
  stay as they are.
- 2 — **the language is written in dsl-lang, and language 1 is gone.** A spec is
  `<name>.intent.dsl`: one statement (`app(Name) { … }`, `bundle`, `contract`, `layer`, `platform`)
  in which every statement is a keyword called with values and a block (`has(count, Int, 0)`,
  `button(add, "Add") { enabledWhen("@draft is not blank") }`, `on(click, add) { step("…") }`,
  `see(title, "Milk", row = 1)`). Names are bare, texts and sentences are strings, options have
  names, types and values are calls (`List(T)`, `Maybe(T)`, `listOf()`, `recordOf(…)`, `minus(5)`),
  tables are `columns`/`row`. One schema, `.dsl/intent.json` (110 keywords: what each block may
  hold, what is required, what stands once), is the grammar: the dsl-lang language server uses it
  in the editor (dsl-lang 0.0.10 finds it for every `*.intent.dsl`) and the compiler checks against
  it first (`intent schema [--write]`). The parser is dsl-lang's own (`@flock/dsl-lang`).
  **What a spec means does not change**: the sentences, the rules, the defaults and the generated
  code are those of 1.1. **Everything a person or a model reads is dsl-lang:** the reference
  (`docs/LANGUAGE.md`, with every keyword in §10), the guide, the skill, `intent expand` and the
  canonical spec, the prompts, the checker's messages and the steps the harness writes down of a
  session that breaks a rule or on which builds differ (`click(add)`, `call(createTicket,
  as("Ann"), title = "x")`, `steerRandom(Die, 4, 6)`). Profiles and themes are dsl-lang files too
  (`lib/profile/ui.profile.dsl`, `theme(name) { look("…") }`; `.dsl/profile.json`,
  `.dsl/theme.json`). **Removed:** the line and brace syntax as something to write or read (a text
  that is not dsl-lang is one `LANGUAGE` error), `docs/LANGUAGE2.md`, `intent fmt`, `intent fix`,
  `intent upgrade`, the pre-1 snapshots they migrated (`tests/fix/`), `NEEDS_LANGUAGE`,
  `NEWER_LANGUAGE` and the `language vNN` warning, and every `*.intent` file: the 184 specs of
  `apps/`, `lib/`, `examples/`, `registry/` and the fixtures are `*.intent.dsl`, and the tests write
  their specs in dsl-lang. `language(2)` is the only version. Fixed on the way: an optional list
  (`Maybe(List(T))`) was printed by `intent expand` as a list of optional values. **Inside the
  compiler** a statement is still lowered, line for line, to the lines the checker was written
  against (`compiler/dsl/lower.ts`), and the printer raises them again (`raise.ts`); no input and no
  output is in that form. Reading the dsl-lang tree directly is the next step. **Not measured:** no
  build was run with a model for this change. The prompts changed (the spec, the reference and the
  messages in them are dsl-lang now; the harness snapshot shows where); a converge round has to
  confirm that builds are as good as before. Not yet: a number below zero other than `minus(n)`
  (dsl-lang has no `-`), and a paste-ready step for a choice a random session made by position.
- 1.1 (in progress) — from OurOS building on language 1 (its decision 0070: intentlang builds
  OurOS). **Forms:** a record without fields (`record Ping`, its value `{}`), a choice with one
  value (`choice Station: Main`), and an api or contract with only events (a source that announces
  and is never called; its implementation publishes from `every` blocks), and a map with text keys
  (`Map T`: a JSON object whose keys are not known ahead, written in key order on both targets, §9.21;
  Elm `Dict String`, TypeScript `Record<string, T>`; checked and migrated value by value; examples
  read a key with `see x.body.key = …` and an empty map with `= {}`; example: `lib/prefs/themeApi`,
  `apps/api/theme-api.intent` and `apps/40-theme.intent`, twin-verified on both targets, first
  attempt), and `Instant` (UTC, to the second, `2026-09-24T07:00:00Z`; every ISO 8601 form with a
  zone is read into that form, one without a zone is refused; no conversion to `DateTime` until the
  language knows time zones; `Instant` is read in its place, so a spec's own `Instant` keeps its
  meaning; example: `lib/notes/remindersApi`, `apps/api/reminders-api.intent`,
  `apps/41-reminders.intent`, twin-verified on both targets, first attempt), and unions of records
  (`union Trigger: Daily = "daily" | Weekly = "weekly"`, told apart on the wire by a tag field,
  `kind` unless `by <field>`; the app reads its own names, the wire carries the wire names, an
  unknown tag is refused; Elm gets a custom type with prefixed constructors, TypeScript a
  discriminated union; asked for since the OurOS review, G4, `docs/reviews/openouros.md`; example:
  `lib/jobs/schedulesApi`, `apps/api/schedules-api.intent`, `apps/42-schedules.intent`,
  twin-verified on both targets, first attempt), and `Json` (a JSON value the spec does not own: a
  notification's `actions`, a chat's `answer`, an action's `payload` for another contract; held,
  passed on and compared, never read into — `TYPE`; canonical on the wire and in stored data, keys
  in order, §9.22; any value fits it, it fits only itself; Elm `Json.Decode.Value` with `sameJson`,
  TypeScript `Json`; a spec's own name `Json` keeps its meaning; an example compares it with a
  literal, `see notify.body.actions = [{ label = "Open", type = "open" }]`; asked for by OurOS:
  `record Ping` dropped every field it did not declare, so an action could only be scheduled with an
  empty payload; docs/design/open-data.md; example: `lib/notify/noticesApi`,
  `apps/api/notice-actions-api.intent`, `apps/45-notices.intent` and `apps/46-notices-watch.intent`,
  twin-verified with DeepSeek, the screen on both targets, the api and the job on TypeScript, the
  harness's only target for them; the screen's first build found one ambiguity, a title sent
  untrimmed or trimmed, and the spec now says `@draft trimmed`). These were `SYNTAX` (or `UNKNOWN_NAME`) errors, so
  no checked spec changes. **Refinement:** as deep as the chain (a base may extend another; each
  is applied in turn and locked; a cycle is `BAD_BINDING`); this lifts a `NOT_YET`. `override
  component` of a component the base imports from a bundle works (it was a `DUPLICATE` error, and
  `intent lock` crashed on it). **What, not look:** the screen tree carries each element's
  presentation (`as`) and its tone (`tone danger when @left is 0`, `tone success`: what a state
  means, from a closed set shared with OurOS's primitives), so a host's theme can draw any app; the
  plain renderers write them as `data-as`/`data-tone`; examples prove a tone with `see level has
  tone danger`. Example: `apps/43-stock.intent`, twin-verified on both targets, first attempt.
  The tree also carries each instance's `component` and each element's `part` in it.
  **Components:** typed params (`param rows: List T`), type parameters (`component Table of T`,
  bound per `use` by what it binds, a mismatch a `TYPE` error at the binding), and slots (`slot body`,
  filled by the app with its own elements: `body { field reason "Reason" }`). Example:
  `apps/44-team.intent` (a generic table and a dialog), twin-verified on both targets, first
  attempt. **A component's own examples** (lifts a `NOT_YET`): `example` blocks inside a component
  and `examples with { … }` (bindings, slot fills, sample state and records); each runs in a host
  app of its own (`compiler/hosts.ts`), checked with the bundle on the bundle's lines and built with
  `intent build <bundle>`; their fingerprints are part of the bundle's version, and a bundle whose
  components prove themselves needs no demo app to publish. Example: `lib/ui/controls.intent`
  (Stepper), twin-verified on both targets, first attempt. **Dismissing:** `on dismiss <section>`
  for a section `as dialog` or `as drawer`; Escape inside it sends it in the plain renderers (both
  targets) and, by the DOM contract, in styled builds; examples `press Escape [in x]`, random
  sessions press it too. `apps/44-team.intent` uses it, twin-verified on both targets.
  **Themes:** a theme is a spec (`theme <name> { "…" }`, optional W3C `tokens`); `intent build` has
  the model write its skin and verifies it on a gallery of every element kind, presentation, tone
  and state in a browser (compiler/theme.ts); `--skin` gives an app build that look instead of the
  default. intent-speclib's `default` and `stad` themes pass; one build of the team app wears either,
  or both, switched at run time. **Focus:** the harness owns a dialog's focus on both targets
  (runtime/ts/focus.ts, every page's `focus.js`): `role="dialog"`, `aria-modal`, `aria-labelledby`
  its title; focus moves in when it opens, Tab and Shift+Tab stay inside, focus returns on close
  (WAI-ARIA's modal dialog pattern). **`screen.mjs` for Elm builds:** the same contract around the
  Elm worker (its `start` and `send` are promises; a host awaits both on every target), with timers
  of its own inside the bundle, so no global is touched. **A terminal host:** `intent run --terminal
  <build>` runs any screen build (`screen.mjs`, either target) in a terminal
  (runtime/ts/terminal.ts): the same screen tree as text, presentations and tones as marks, the same
  events from keys, a dialog's focus kept as in the browser; no third code generator. A spec that uses a form newer than its own `language` line
  is an error (`NEEDS_LANGUAGE`, as Go's `go` line), and `intent fix` raises the line; an expanded
  spec prints the line its forms need. Example: `apps/39-weather.intent` with
  `lib/weather/*` and `apps/api/weather-api.intent` (twin-verified on both targets, first attempt).
  **Harness contracts (STABILITY.md §5):** the plain (unstyled) renderers put `data-el` on every
  element, as the styled ones did; every row carries `data-row="<its key>"` (the key its events
  carry), and a styled build whose `data-row` is not the row's key is refused; options carry
  `data-option`, the chosen one `aria-pressed`. The compiler asks for a record's key as the key of
  a row that shows it. `intent check --json` and the new `intent build --json` are promised
  formats, and so are the exit codes (`0` done, `1` failed, `2` a usage error). **A host entry:**
  a TypeScript screen build holds `screen.mjs` (contract `intent.screen/1`): the same core the
  examples run, with no platform; the host gives the clock, the size, the saved data and a seed,
  and performs the calls (docs/design/screen-host.md). App code may not use the platform (`fetch`,
  timers, storage, the DOM), checked like randomness. **A job host entry** (OurOS request 4): a job
  build also holds `job-host.mjs` (contract `intent.job/1`), the same core with no platform and no
  global: `start({ transport, clock?, saved?, seed? })` takes the host's transport (the shape of
  `__intentTransport`) and what it kept, `run({ event?, tick?, clock? })` resolves with the job's
  data once every call is answered, `stored()` gives the stored fields back; calls go out once each,
  without a key (the host owns keys and retries, as for a screen). `job.mjs` and the global
  transport are unchanged for existing hosts (tests/job-host.test.ts). **Providers:**
  `llm replay` answers each call from what was recorded for exactly its prompt (build logs, or
  `INTENT_RECORD`'s files), so a recorded build replays in CI without a model. **Fixes:** the
  TypeScript target's `Clock` has `size` when the spec has `sizes`, and the harness's own entries
  type it with the spec's `Size` (a TypeScript build that read `@size` failed to compile); `intent
  check --json` writes its whole report before it exits (into a pipe it was cut at 512 bytes); an
  api's random sessions no longer need an endpoint. **An optional list** (found by OurOS: there was
  no clean way to write one): `List T or nothing` has always parsed as a list of `T or nothing`
  (`or nothing` binds to the type word right before it, as `?` does in Kotlin's `List<T?>`), and
  the one spelling that parses as a list that may be absent, `Maybe List T`, got a `SPELLING` hint
  whose rewrite (`List or nothing`) changed what the spec meant, and `intent fix` wrote
  `List or nothing T`. Making `List T or nothing` mean an optional list would read more naturally,
  but a spec that says it checks under language 1 with the other meaning (a list whose items may be
  nothing; `null` items accepted on the wire), so changing it is breaking (STABILITY.md §3, rule 2)
  and waits for an edition. The smallest change that keeps every spec's meaning: `Maybe List T` and
  `Maybe Map T` are the reference's spelling of a list (map) that may be absent (§1 says so, and how
  `or nothing` binds), the hint and `intent fix` leave them, and `Maybe T` for any other `T` is
  still rewritten to `T or nothing` (tests/optional-list.test.ts). No spec in this repository,
  `lib/` or the registry wrote `List T or nothing` or `Maybe List`.
- 1 — the first stable version (stamped on v73's language). **What language 1 is:** a spec says
  what an app must be — its records, choices and refined types (`ref` references with declared
  keys, `T or nothing` with nothing-safety, random values drawn from types), its state (`stored`
  state survives a restart), derived values, one or several screens with elements and
  presentations, handlers written as structured steps (`if`/`else`, `for each`, `answer`,
  `stop`) with English only in the leaves, `always` rules (checks, sentences over the data, and
  rules over changes), access rules, and examples that prove it. The same language describes
  services (`profile api`: endpoints, events, contracts with declared effects, layers such as
  CORS and API keys, access with default deny and an audit), jobs (`profile job`), bundles that
  carry their own examples and rules, and refinement of a published app (`extends` with named
  overrides). §9 of the reference gives a default wherever a spec is silent. What a `language 1`
  spec means, the harness contracts (`data-el`, `sourcemap.json`, `manifest.json`, `job.mjs`, the
  wire, the audit, stored data) and the compiler's error codes stay the same across 1.x.
  **What this round changed:** the version line is `language 1` (later `language 1.2`, or
  `language 2` for an edition), with no `v`; it is the lowest version the spec needs, and a newer
  one than the compiler's is an error (`NEWER_LANGUAGE`). A spec without the line means `language
  1` (v71 read it as "the current language"). A pre-1 `language vNN` reads as `language 1`, with a
  `LANGUAGE` warning that `intent fix` rewrites. Every version-conditional rule collapses to its
  language 1 behaviour: an api with a key layer and no `access` block is a `NO_ACCESS` error
  whatever its line says (std.quality's `NO_ACCESS` hint for older specs is gone). The reference's
  header is `language reference (1)` and intent.lock pins `@language 1 sha256:…`. A changed
  `@model` in intent.lock stays a `LOCK` warning for `intent check`, and `intent build` and
  `intent converge` refuse until `intent lock` (tests/cli.test.ts). `intent publish` refuses a
  spec without a `language` line. A bundle's computed version now also counts every record field's
  type (not only a contract's), each choice value's wire name, the bundle's `always` and change
  rules (a component's too), and a contract's events: removing or changing one is a major
  version (compiler/registry.ts `apiOf`, tests/registry.test.ts). An `answer` message is a
  template like any other: `answer 409 "Already taken by {that ticket's @assignee}"` is a
  `NOTHING` error when the hole can be nothing (tests/checker/holes.intent,
  tests/checker/holes-screen.intent); it found one in apps/api/desk-api.intent, which now says
  `{that ticket's @assignee, or "someone" when there is none}` (the same answer, since the
  condition asks for an assignee). Every spec in apps/, lib/ and the checker, harness and ambiguity
  fixtures says `language 1`; tests/fix/ keeps its inputs as they are (they test the migration).
  runs/openouros stays at `language v21`: it is the v21 snapshot the OurOS review
  (docs/reviews/openouros.md) was written from, and after `intent fix` it still has ten errors that
  need judgement (docs/STABILITY.md §4 lists them), so it is history, not part of the
  compatibility suite. docs/STABILITY.md is final; docs/TOOLS.md, the skill, README.md, AGENTS.md,
  docs/PLAN.md and docs/GUIDE.md say `language 1`.
  **From held-out round 4** (runs/r1-held-out-4/report.md: three independent authors wrote a chores
  app, a clinic booking app and a to-do list from the reference alone; codes H/K/R/G are the
  report's). *Harness:* a screen's examples run against a provider that draws and reads the clock
  (H1, G5): every request the driver sends a provider carries the example's clock (the screen's, or
  the provider's `examples start at` when the screen reads none) and the provider's own draws,
  seeded from the example's name and the alias; `steer random T` in a screen's example goes to the
  provider when only the provider draws a T (a type both draw is a `STEP` error), a steered value
  the provider never draws fails the example, random sessions write the provider's draws down, and
  a screen's `wait` moves the provider's clock and runs its recurring work (compiler/exec.ts,
  compiler/drawer.ts `routed`; tests/provider-draws.test.ts, with the new pair apps/38-raffle.intent
  and apps/api/raffle-api.intent over lib/raffle/raffleApi.intent). The incremental store is keyed
  by the spec file, not the app's name (two specs named `app Todo` shared one), and a build logs
  why it reuses nothing (H2; compiler/incremental.ts, tests/units.test.ts). Elm and TypeScript word
  an answer that does not fit the contract the same way: "<endpoint> answered <status>, but the body
  does not fit the contract", also for a body where the contract declares none
  (tests/answers-parity.test.ts). `intent converge`'s cost column includes the twin builds of an
  app's providers and of its service and client layers, each counted once per run
  (compiler/twin.ts `buildDeps`, compiler/converge.ts). *Where a contract lives* (G1, G2, K4): like
  a bundle, in `lib/<area>/<name>.intent`, named and never given as a path, locked, and never
  imported (its names come with `uses` / `implements`); the errors say so exactly (`implements
  "./x.intent"`, `uses "lib/…"`, `uses x` without `as`, importing a contract, a contract not
  found). The authors' chores and clinic contracts moved to lib/home/choresApi.intent and
  lib/clinic/bookingsApi.intent (content unchanged), and every apps/held-out-4 file checks clean in
  the repository (tests/heldout4.test.ts). *Checker:* the hint for `its @due exists` on a `T or
  nothing` names the form that works, `there is a @due` (K1); a click on a button that is disabled at
  that step is a `STEP` error wherever the checker can tell (K2, R1: §4 and §9.6 now agree that an
  example may not click it; compiler/disabled.ts); no `ACCESS` cascade from a provider with errors
  (K3); `GUESSABLE` for a drawn code a contract takes back as input (K5); `UNSTEERED` only for a
  value the example drew, never a seeded one (K6); `UNENFORCED` reads `only the @owner … may` (K7);
  `the minutes between @now and that booking's @start is below 1440` compares the minutes (K8);
  `used to be`, `the previous @x` and `was` on an unmarked field outside `always` are `CHANGE`, and
  an order on a `T or nothing` row field in a filter is `NOTHING` (K9; apps/held-out-4/todo.intent
  says `whose … there is a @due and @due is before @today`). *Language:* an order is typed, `<list>
  sorted by @due, earliest first, then by @id` (G3; §2, §9.19: a stable sort, nothing last, text by
  character codes), sorted by the harness (`Fmt.sortBy`, the same on both targets,
  tests/fmt-parity); `, highest @id first` and `, @name from A to Z` are `SPELLING` that `intent fix`
  rewrites (it rewrote apps/api/{desk,expenses,payouts,tickets}-api, held-out-3/approvals and
  held-out-4/clinic-api). `for each` is a step of an endpoint too, also over a row's inner list (G4).
  Time is typed in words (G6, §3b): `N minutes / hours / days / weeks after (before) A`, `the minutes
  / hours between two moments` (whole, toward zero: `Fmt.hoursBetween`), `the days between two
  days`; months and years are not units. A new id comes from a counter in state (G14, §5: `@id =
  @nextId`, `increase @nextId by 1`); std.quality's new `REUSED_KEY` warns where `the highest @id + 1`
  hands out a removed row's id while something keeps ids (apps/held-out-4/todo.intent, which has an
  undo, now counts). `any caller with a role may call …` is a permit (G11). Alternatives without
  `otherwise` must name every value of one choice (`TYPE`), and a choice value named like a refined
  type is `DUPLICATE` (G12, G13). Documented (G7, G12, G13): the key layer's 401 messages and the
  other std layers' answers (§4j), the std library's params (TOOLS §7), where `language 1` goes after
  a header with a purpose, one namespace for types and choice values, a `ref` param in the body
  (`body slotId: ref Slot`, then "that slot"), refined path params, `there is a booking in @xs whose
  …` naming "that booking", an inner row reading `that task's @f`, `ref X or nothing`, plain lists in
  table cells, `answers 200 List T`, `every endpoint answers 401 Problem` in an api without a
  contract. The skill's interview covers apis, roles, deadlines and generated codes, says which edge
  cases the interviewer decides and which it asks, and points at no file of this repository (G15,
  G16). *Found by the builds after these fixes:* the harness ran `init` (the spec's `on start`)
  before it put the stored fields back, on both targets and in the browser, so the chores screen's
  `on start { if @apiKey is blank { stop } … }` saw the default after a restart and loaded nothing.
  Now the rule is stated (§4 Stored state, `on start` in §4i and §5, §9.20: stored fields are
  restored before `on start` runs; `on start` sees what the app remembered) and the harness owns
  the order: in an app with stored fields and `on start`, `on start` is the message `Started`, not
  `init` (which is the app from its defaults); every entry (the Elm browser entry and test worker,
  the TypeScript browser entry and test entry, with several screens too, the job entry, the styled
  entries) starts with `init`, puts the stored fields back and then sends `Started`, whose calls go
  out after `init`'s. The driver's restart check reads the data right after the restore (the test
  entries' `restored`), since `on start` may change a stored field. An api has no `on start`
  (`NOT_YET`; it was accepted and ignored). Apps without both are unchanged
  (tests/start.test.ts: stand-ins on both targets, the drivers and a real browser).

- v73: the language review's round before the v1 freeze: one spelling per form, and two meanings
  made exact. Every old spelling still reads, as a `SPELLING` warning that `intent fix` rewrites
  (a generic rewrite: a diagnostic worded "`A` is written `B` … (`intent fix` rewrites it)"), and
  every spec in apps/, lib/ and the test fixtures (not the deliberate `# expect:` lines) was
  migrated with it, by hand where it reported a judgement.
  **Nothing.** Asking is only `there is a @x` / `there is no @x` (`@x is set`, `@x is not nothing`,
  `@x is nothing` are spellings); `nothing` is only a value (`set @x to nothing`, `from nothing to
  @A`, `= nothing` in examples); the fallback is only `…, or B when there is none` (`A (B when there
  are none)` and `, or B when there is no @x` are spellings; `(none when there is no @x)` on a list
  is dropped: the list is empty anyway). A cast from `visible when` reaches values shown inside the
  element, never the handlers of its buttons. `Maybe T` and `@newToken` left the reference (`intent
  fix` still rewrites them). **Nothing on the wire:** a `T or nothing` is always written as `null`,
  never left out; on input `null` and a missing key are both nothing; for a `T`, a missing key is
  "is required" and `null` "must be <type>" — the TS runtime (api input and output, calls, the
  typed client) and the Elm decoders (`jsonOptional`: a wrongly typed value is no longer read as
  `Nothing`) do exactly that. `see x.body.f = nothing` is allowed in examples; `is absent` is for
  headers, events and paths outside the declared type, and on a declared field a `STEP` error that
  `intent fix` rewrites. **Access and nothing:** in an access condition a value that is nothing (a
  `T or nothing` field, an absent param, a hop to a gone row, a request without a key) makes the
  condition undecided — a permit does not hold, a forbid does — the one place Kotlin's `==` does
  not apply, so `is not the @caller` on an unassigned ticket refuses; an order on a `T or nothing`
  in a condition is `NOTHING`; the missing-root 404 exception stays. support.tickets' `assignee` is a
  `Text or nothing` now (desk-api proves the unassigned case). **The endpoint's row:** `path id: ref
  Ticket`, then `if that ticket does not exist { answer 404 "…" }`, and "that ticket" is the row
  (a smart cast, as in access rules; a read before asking is `NOTHING`); `if no ticket has that
  @id` is the spelling, and the tickets and payments contracts take `ref` params. **Loops:** `for
  each @notice in @notices whose @expiresAt is …`, and `@notice's @expiresAt` inside (`where` and
  `.` are spellings). **Other spellings:** `answers <status> <Type>` everywhere (`returns T` is
  rewritten to one `answers` line per status the endpoint answers, 401/403 included where access
  can refuse); a server's layers are `layer auth = std.http.apiKey { … }` (`use` stays for
  components and `intent.project`, `uses` for clients); `the error` and `its body's @f` (not `the
  error in its body`, `the @f in its body`); `that ticket's @status is @Archived` in access;
  `anyone, without a key, may call`; `sizes Compact | Standard` and `size Standard`; `14 days
  after @today` (not `@today + 14`). **Selects without a sentinel:** `select x from list.f` edits a
  `Text or nothing` (nothing: none chosen; `clear @x` / `set @x to nothing` un-picks); the
  harness's `Pick.selected` is optional on both targets; a select that always has a choice may keep
  a `Text` with a default of its own. **Derived draws** are drawn once per event (request, click,
  tick, recurring run) and keep that value for the whole event, also after what they exclude
  changed; the harness keeps the value (`drawsFrom`), never the build. **Names:** the reserved set
  is Intent's own words (`key`, `nothing`, `true`, `false`, `random`, the type words); the harness
  mangles an identifier that is a target's keyword or a generated name (`type_`, `Model_`), and
  tests/harness/compile.ts builds and runs specs with fields `type`, `in`, `of`, `new`, `class`,
  `when`, `fun`, `val`, `object`, `is`, `as` and records `Model`, `Msg`. Qualified declared names
  (`pager.page: Int = 1`) read only in an expanded spec (its first line says so); an author gets a
  `SYNTAX` error. A change rule through a reference is `CHANGE` (write it on the record it belongs
  to); `COLLISION` for a key unique within its row suggests `not among that task's @items's @code`.
  **The reference** is renumbered in order (§4a…§4j); tooling moved out of the compiler's prompt
  into docs/TOOLS.md (commands, locking, projects and the registry, `intent fix`, settings and
  `INTENT_*` variables, the checker's code tables — tests/diagnostics.test.ts reads them there);
  rules stated twice are stated once (§9 keeps the default and a pointer); §8 and §9 say behaviour,
  not helper names; row counts moved to the example steps; every `app` example has its purpose;
  one step per line. Its examples are checked: a block tagged `intent-excerpt` must use the
  language's syntax and one spelling (tests/docs/snippets.ts, 41 excerpts, and docs/TOOLS.md
  too). A new §5 idiom says which phrase names which row ("the ticket", "the new ticket", "that
  ticket"). The prompt: LANGUAGE.md from 120,496 to 106,045 bytes (docs/TOOLS.md: 23,991).

- v72: robustness. No language change: the reference stays at v71. Offline soundness tests (a fuzz
  driver over mutated and generated specs, and `intent fix` on six old snapshots of this repository
  and on openouros) found the checker, `intent fix`, the printer and the command line wrong in ways
  that a v73 of many `intent fix` rewrites could not rest on. The checker: a key that is a reference
  (`key id: ref Item`, or two records whose keys refer to each other) is a `TYPE` error, where it
  recursed until the stack ran out. A step of many parts (`clear @a and clear @a and …`) is split in
  one pass (1,000 parts took 75 s: cubic), and so are alternatives (`A when C; B when D; …`) and sums
  (`1 plus 1 plus …`, which also overflowed the stack); a condition of more than 100 joined parts is
  left untyped (`LONG_SENTENCE` already asks to name its parts); a line with a `SYNTAX` error is not
  typed; where an example's click goes is worked out once per button. Each mistake is said once: a
  choice value listed three times, a key type that several references meet, an undeclared name used
  twice on a line (a value and its `visible when` count as one line), `that task` twice in a step, a
  reserved word in a job's state (also its screen), a table column named twice, empty choice values and
  call arguments (said as empty); an inner row's unknown field names its item (`items of row 1, item
  2`); a second `answers 201` in one endpoint is a `DUPLICATE`; `on event tickets` / `on answer
  tickets` without the event or endpoint is a `SYNTAX` error (it said "no event `undefined`"), and a
  design line `constructor: x` is an unknown setting (it crashed the checker). A platform without a `function` says so
  instead of `see undefined = …`; the `UNMARKED` hint no longer takes `read as a whole number` or
  `is a number` for a name `number`. A declaration identical to the one an import brings (same fields,
  same values) is that declaration, not a clash. `intent fix`: only references get their `@` (never
  the name a line declares, `text total = total as money`); a word that is also the endpoint's request
  param (`whose id is id` with `path id`), is in its sentence twice, or follows `that`/`something` is
  reported (`needs you — …`), never guessed; fixes are tried per kind, then one by one until none is
  left to keep, and each is kept only when it adds no error, compared as (file, line, code), so a fix
  that trades one error for another is refused and said (`not fixed — …: it would add …`); the
  `language vN` line is written unless it breaks the syntax, and what the newer language makes an
  error (`NO_ACCESS` from v70) is reported as the author's; it lists every error left (with the lock)
  and says when to run `intent lock`; `language` goes after the header, also in the old indentation
  syntax; a second run changes nothing. `intent expand` reads back clean for every spec in apps/ and
  lib/: an endpoint's `answers` (an app's and a contract's) are printed, a contract's endpoints have no
  steps and no components, a platform's `function`s and an app's `import` of a platform are printed, a
  client's endpoints are notes under `uses`, `only` is printed, an empty label stays (`button add ""`),
  and a component's qualified names (`pager.page: Int = 1`, `button pager.next`) read back.
  The command line: a missing file or a directory is one line on stderr for every command, never a
  stack; `intent expand` writes only the spec to stdout (its report to stderr). A clean checkout: a
  service's generated tsconfig.json no longer holds this machine's path (Node's types are named on
  tsc's command line), nor does a styled build's; the README says what a fresh machine needs
  (`npx playwright install chromium`, Elm's packages on the first build), and `intent doctor` checks
  Chromium and Elm's packages. New tests: tests/mutants.test.ts (mutants of every spec, a fixed seed:
  no throw, nothing said twice, no `undefined`, every line exists), tests/perf.test.ts, tests/cli.test.ts,
  checker specs (`keyref`, `once`, `platform-empty`, `handlers`), the expanded form of every spec in
  tests/print.test.ts, and `intent fix`'s cases and idempotence in tests/fix.test.ts. The harness
  snapshot changed only where the printed spec changed (the prompts of 17 specs that have endpoints,
  clients or platforms) and in the services' tsconfig.json.
- v71: security and verification fixes, from an independent review of the compiler, the harness and
  the runtime. No new syntax. Access: a refinement's `access` rules are checked rule by rule on their
  own lines (they were skipped, as the merged block kept the base's line), and the checker and the
  plan share one compile step, so a condition the plan cannot enforce is an error instead of being
  dropped (a wider permit); a `hear` rule reading the payload is compiled per event. An api without a
  `language` line is read as the current language (`NO_ACCESS` is an error there);
  `apps/held-out-3/lockers-api.intent` and `apps/api/members-api.intent` got access blocks. The key
  layer's 401s are audited (no caller, no key). A permit that held only because the request's row was
  missing no longer lets a 2xx on that row through. An open event stream passes the layers again before
  every event (a revoked key's stream closes), with or without an access block. The server's plan no
  longer carries the test keys. Generated code: spec text in a comment goes through one escaper (`*/`,
  `-}`, `{-`, line breaks), Elm strings use Elm's escapes, the page title is HTML-escaped, and a path
  (an endpoint's, a screen's) is `/` with letters, digits, `. _ ~ - /` and `{x}` holes (`SYNTAX`).
  The browser takes an api's address from the page's `<meta name="intent-api">`, never from its URL
  (`?api=` sent calls, and their keys, wherever a link said). Once: keys are stored per `[caller, key]`
  (no caller can spell another's), an anonymous key is kept only with 128 bits (32 hex digits), new keys
  are 128 bits from `crypto.getRandomValues` (never `Date.now`/`Math.random`), an undo's key is
  `undo-` and a SHA-256 hex digest naming the call it takes back (header-safe, fixed length), and a
  clock with seconds no longer keeps keys forever. Chance: `random`/`shuffled` outside the five forms
  is `RANDOM` (`a random number from 1 to 6` was read as English), `@deck shuffled.` and `a random one
  of the @deck` are the forms they look like, `@key is <draw>` is `COLLISION` too; a build may import
  only the generated interface and the harness's helpers (TypeScript: `./spec.ts`, `./fmt.ts`,
  `./api.ts`; Elm: `Spec`, `Fmt`, elm/core's pure modules), no spelling of `Math.random`, `crypto`,
  `performance`, `Date.now` gets through a string-aware reading, and in tests `Math.random` and Web
  Crypto throw; draws never fall back to a fixed seed (the server refuses, an Elm page draws nothing
  without one, styled pages of apps that draw are not built yet). Change rules: a rule on a record's
  key is `CHANGE` (rows are matched by key, so it could never fail); `the @x never goes down` is the
  named form. Verification: a session a build crashed on is a disagreement, also when every build
  crashed, and a build that crashes on most sessions fails; a hunt whose sessions crashed or could not
  run is a failure, not a clean hunt; `see every` in an example fails on a missing list or field; a
  number with a `,` on screen is refused, not read as a decimal; a raw `request` step is checked like
  a call (contract, refusals, `always`); a mutant is caught only by an example that was green. The
  build cache is keyed on the harness's import closure, the runtime, the standard library, the tool
  versions and the verification depth (sessions, length, repairs), runs the examples again on a hit,
  and several processes share it safely (a lock per key, directories that appear whole); the
  invariants cache is keyed on its prompt and Fmt too. The server refuses a body over 1 MiB (413,
  `INTENT_MAX_BODY`). The TypeScript and Elm code readers and steered picks share one test table.
- v70: access control (`docs/design/v1-access.md`, the last v1 feature). An api's `access` block says
  who may call which endpoint and hear which event, and the harness enforces it on the server before
  the endpoint runs, with default deny once a spec has the block. Permits: `anyone may call …` (no
  key; the harness binds the key layer's `public` from these rules, and binding `public` by hand next
  to the block is `ACCESS`), `any caller may call …`, `a @Role may call …` (`a @Clerk, an @Approver or
  a @Lead`), `… may call every endpoint`; forbids: `no one may call … when …`, which win over permits;
  `may hear @event` / `every event` for events, filtered per stream on `GET /events`. Roles are a
  `choice`, and who holds them is data: `roles = grants`, a state list with `who: Text` and one choice
  field, read on every request (a revoked role counts from the next request, also before a remembered
  idempotent answer is replayed). Conditions are typed whole, never judgement: a field of the row is
  (not) the caller (through references too: `that ticket's @project's @owner`), the caller is (not)
  in a list field of the row, the row is (not) a choice value, a param against a literal or a state
  field, a field of an event's payload is the caller; joined with `and`. "That ticket" is the row a
  `ref` param names (`path id: ref Ticket`; the wire keeps the key). A missing row has nothing to
  protect (its row conditions do not refuse); a condition that cannot be decided (a reference whose
  row is gone, an absent param) makes a permit not hold and a forbid hold (ASVS 4.1.5, departing from
  Cedar); an anonymous caller equals nothing. Refusals: `403 {"error": …}` with the deciding rule's
  message (a forbid's, or a covering permit's whose condition failed), `"Not allowed"` otherwise; the
  key layer's 401 where a key is needed. The harness: the block compiles to a plan (`accessPlan.ts` in
  the build, `access.json` for the drivers) that one reviewed decision reads (`runtime/ts/access.ts`,
  the order: layers, route and input, access, remembered answer, endpoint); the handler never runs for
  a refused request, and every test checks that a refusal changed no data and published nothing (a
  built-in rule); an audit of every refusal and every permitted non-safe request (`at`, `caller`,
  `endpoint`, `decision`, `rules` as file:line, `status`, the idempotency key; never a secret), kept
  outside the app's state, appended to `INTENT_AUDIT` on the server; `x-intent-source` names the
  deciding rule or the block's default denial; `sourcemap.json` lists each rule with what it covers,
  each endpoint's and event's rules, and a screen handler's provider rules per call. Examples: `call x
  as "Ann" with …` (the key layer's new `acts as` line says how), also another client's call in a
  screen's example, and `see audit has 2 rows` / `see audit[1].caller = "Ann"`. Random api sessions
  call as every example caller, every key's owner and anonymously, and twin builds compare the
  audit. `intent mutate <api> --build <dir> [--screen <spec>=<dir>]` drops each rule (and each
  condition) and reports the mutants no example catches, on existing builds, no LLM calls. Checker:
  `ACCESS` (a block in a screen, job, contract or bundle; no layer, or two, provides `caller`; bad
  grants; a role without `roles =`; a condition outside the forms; a forbid without a condition;
  `anyone` with a condition; `public` bound by hand; `as "Zed"` with no key), `UNGRANTED` (warning:
  nothing permits an endpoint or event), and the existing `UNKNOWN_NAME`, `TYPE`, `NO_ROW`, `HOME`
  and `CONTRACT` (a restricted endpoint must declare 403, and 401 where a key is needed). std.quality:
  `NO_ACCESS` (a key layer and no block; an error for specs that declare `language v70`),
  `HAND_ACCESS` (a 401/403 on a condition about the caller next to a block), `ACCESS_UNPROVEN` (a
  rule no example proves both ways), `UNENFORCED` (a screen-only app that promises who may do what;
  `apps/held-out-3/approvals.intent` gets it, unedited). Apps: `apps/api/desk-api.intent` migrated (its
  hand-written 403 is now a rule; Eve holds a key and no role; a lead solves any ticket), with
  `lib/support/deskApi.intent` taking `ref Ticket` params and declaring 403; `apps/api/payments-api.intent`
  behind keys (anyone pays; the shop refunds; the till looks up and sends receipts), so
  `apps/18-checkout.intent` gives refunds with a staff key through `std.http.sendKey`; new
  `apps/api/expenses-api.intent` (`lib/expenses/`: four eyes as a forbid, change rules, events per
  submitter) with its screen `apps/37-expenses-ui.intent`, and `apps/api/payouts-api.intent` (an
  amount limit, a second approver, a lead who may do both but never on their own payout, roles
  granted and revoked by an admin, separation of duty in `always`). `std.actions` is documented as a
  brake, not access control (`apps/20-approval.intent` says so in its purpose). `parseString`,
  `typeToString` and `suggest` moved to `compiler/words.ts` (re-exported by the parser), so the
  harness can read access rules without importing the checker.
- v69: random values (`docs/design/v1-random.md`). A value is drawn from a type that lists its
  values: a choice, an `Int from a to b` (both bounds, at most 2^32 values), or a new refined form,
  the code: `type PickupCode = Text of 6 digits`, from a closed set of alphabets (`digits`, `hex
  digits`, `capitals and digits`, `letters and digits`, `unambiguous letters and digits` = Crockford's
  32, or `from "…"`; `BAD_BINDING` for a character twice or fewer than two). An `unambiguous` code
  is read forgivingly as input (lower case, `o` for 0, `i`/`l` for 1, hyphens ignored) and kept in
  its normal form; the interface has `readX` next to `isX` (TypeScript `readCode` in the runtime's
  api.ts, Elm `Draw.readCode`); an api reads a code param as its alphabet says (`400 "<name> must be
  a valid X"` otherwise); in JSON a code is a string. Five typed draw forms: `a random @T`, `a random
  @T not among @xs` (a `T or nothing` under 2^64 values, handled as any nothing: v66), `3 random
  @T`, `a random one of @xs` (an item or nothing), `@xs shuffled`, plus `the first 5 of @xs`.
  Checker: `RANDOM` (a type that does not list its values, a list of another type, not a list, a
  non-whole count, a draw in an element, a screen's derived value, `always` or `on start`),
  `COLLISION` (a key filled from a draw without `not among` under 2^128 values, with the birthday
  estimate), `NOT_YET` for a draw in a loop inside a loop, `RESERVED` for an api alias `random`,
  and for steering `TYPE` (a value not of its type) and `STEP` (a type nothing draws). std.quality:
  `REDRAW` (an answer that draws the stored type again), `UNSTEERED` (an example compares a drawn
  value with a literal it did not steer), `GUESSABLE` (a drawn type under 128 bits taken as input),
  `SPELLING` for `@newToken` (`a random @Token`; `intent fix` rewrites it where its endpoint uses
  it once and imports `std.text`, which now has `type Token = Text of 32 hex digits`).
  `TRANSITION_UNPROVEN` now counts a record field's default as where a new row's field starts.
  Examples steer: `steer random PickupCode = "308122", "555001"`, `steer random shuffle keeps order`
  / `reverses order`, `steer random pick 3`; a steered value `not among` excludes is skipped; one
  still queued when the example ends fails it. The harness: every draw is HMAC-SHA-256(event seed,
  "site|row|index|block") on std.crypto's reviewed SHA-256 (now also exposed on bytes: `sha256Bytes`
  in TypeScript and Elm), rejection sampling, Fisher–Yates, `not among` listing the free values when
  half or more are taken (runtime/ts/draw.ts, runtime/elm/Draw.elm, the same values: tests/random.test.ts);
  a value depends only on its place, so twin builds agree whatever order they evaluate in. Each
  place a sentence draws is a typed function of the generated `Draws` (`roll1()`, `deposit1(taken)`),
  passed to `update` (TypeScript: last; Elm: before the message), to an endpoint's handler (third)
  and to recurring work; `sourcemap.json` lists them (`draw roll1`: its unit, form, type and bits),
  `draws.json` tells the driver. Production seeds: Web Crypto per event in the browser (Elm: a
  base seed in the flags and an event counter), 32 bytes from the OS per request on the server. In
  tests every event's seed is HMAC(SHA-256(the example's name, or the session's), its number); the
  steered values go to the draws in the spec's order (site, row, index): with values queued, the
  entry runs the event once with a steer that only notes the places asked (its result dropped), then
  for real (Elm evaluates a `let` bottom-up, so the order it asks in is not the steps' order). Random
  sessions hand out an edge value for about one draw in five (a range's bounds, an alphabet's first
  and last character, a value already drawn for `not among`, a kept or reversed order) and write
  every unsteered draw before its action as `steer random …`, so a failing session pastes as an
  example that draws the same on any seed; api sessions steer edge codes (sometimes twice). A module
  that makes its own randomness (`Math.random`, crypto, Elm's `Random`) is rejected before its
  examples run. New apps: `apps/36-table.intent` (dice, a deck, a card; both targets),
  `apps/api/invites-api.intent` (unambiguous codes, a key drawn `not among`, read forgivingly);
  `apps/held-out-3/lockers-api.intent` draws its pickup code (`not among` the waiting parcels'),
  and `lockers.lockers` declares `PickupCode = Text of 6 digits`; `apps/api/members-api.intent`
  draws its keys (`a random @Token`).

- v68: lists inside list rows (`docs/design/v1-nested-lists.md`). A record may hold a list of
  another record it owns (`items: List Item = []` in `record Task`), seeded in its table cell with the
  literal of call arguments (`[{ id = 1, label = "Milk" }, { id = 2, label = "Eggs", done = true }]`:
  `UNKNOWN_NAME` for a field the inner record lacks, `TYPE` for a value that does not fit,
  `BAD_BINDING` for a missing required one, `DUPLICATE` for two with one key in a row). Inside a list
  row, `list items of Item { … }` shows the row item's field (`BAD_BINDING` without one, `TYPE` for a
  list of another record), or with `= …` a value computed per row (`its @items whose @done is false`,
  `TYPE` when it is not a list of that record). A row and its inner rows are one scope (`DUPLICATE`).
  Two levels: a list inside an inner row, a record field `List R` whose `R` holds a list of records,
  and a record that holds a list of its own kind are `NOT_YET` (the list inside a row, and the list
  in a table cell, were). In a handler of an inner row's element "that item" is the inner row,
  "that task" the row around it, `its` the inner one (`NO_ROW` for "that item" on an outer element);
  a checkbox, field or select in a row now introduces its row too, not only a button. Typed forms:
  `add a @R to (the end of) that task's @items with …`, `remove that item from that task's @items`,
  `clear that task's @newItem`, `its @items whose …`, `the X in that task's @items whose …`, `there is
  no line in that order's @lines whose …`, `every @done in that task's @items is …`, `the sum of
  @qty times @price over its @lines` (the value read per row, before `times` splits it), and a chain
  through two lists flattens: `@orders's @lines` is a `List Line`, every line of every order. Steps
  name a row inside a row with one `on row …` per level, innermost first (`toggle done on row 2 on
  row 1`, `click removeItem on row with "Milk" on row with "Groceries"`, `on row 2 of items on row 1
  of tasks`); `see items on row 1 has 3 rows` counts one row's inner list; `see every row of items`
  checks every inner row. `STEP` names the rows a step needs (too few, too many, levels swapped).
  `RowRef` gets a `parent` (the outer level). `SHADOWED` also hints at an inner element named like
  a field of both rows' records. The harness: the Screen has a row type per list (`TasksItemsRow`,
  a field of `TasksRow`); an inner row's events carry both keys (wire `target:
  "tasks.items.removeItem"`, `key`, `keys: [outer, inner]`; TypeScript `{ outerKey, key }`, Elm
  `TasksItemsRemoveItemClicked outer key`); per nested list both targets get the row keys
  (`taskRowKey`, `itemRowKey`: the record's key, else its place) and the update of one inner row by
  the two keys (`updateTaskItems`, `removeFromTaskItems`), so the model never writes the nested
  update; seeds carry their inner rows. Apps with lists inside rows hand over their data: after every
  step the driver checks that inner keys are unique within each row and outer keys are unique
  (`keys.json` with `inner`). The driver walks a path of rows (outer list → row → inner list → row);
  random sessions pick an outer row, then an inner one (fields and selects in rows now carry their
  row too), and print nested steps paste-ready. Change rules read a record whose rows live only
  inside one state list's rows (`a @Line's @price never changes`), matched by the path of keys. The
  DOM contract: an element belongs to its nearest `data-row`; the styled driver walks the path;
  `Rects` keys are `tasks[1].items[2].removeItem`. The source map keys an inner element
  `tasks[].items[].removeItem`. Runtime: `Wire` has `keys` (Elm `keys : List String`), the plain
  renderers pass the path. A `table` inside a `table` row is `NOT_YET`. Elm: a record named like a
  type `Basics` exposes (`Order`) gets a note in `Spec` to write it `Spec.Order` (it is ambiguous in
  `App.elm` otherwise). An api that stores nothing starts from its defaults when a random session
  restarts it (`steer … restart after effect`); its test client crashed before. New apps: `apps/32-checklists.intent`, `apps/33-order-lines.intent`,
  `apps/35-recipes.intent` with `apps/api/recipes-api.intent` (contract `kitchen.recipesApi`, bundle
  `kitchen.recipes`: recipes with their ingredients inside them, read-only from an api).

- v67: invariants over changes (`docs/design/v1-changes.md`). A `- sentence` in `always` may relate
  the data before a step to the data after it. Four named forms need no judgement and the harness
  checks them itself (`compiler/changes.ts`, `changes.json` in a build, both targets, no LLM):
  `<subject> never changes`, `never goes down` / `never goes up`, `only changes from @A to @B [or
  @C][, from @D to @E]` (a transition table for a choice or yes/no field) and `<rows> is never
  removed`. Subjects are a state field (or a field of one), `a @Ticket's @id` (every row's field),
  or rows, `an @Expense [in @expenses] [whose … was/is …]`, read in the record's home list (the
  same rule as following a `ref`, `compiler/homes.ts`: `HOME` without one) and matched by key
  (`NO_KEY`). The general form, for the stage with its probe: `@x before` (of `@x`'s type; a row's
  field before is `T or nothing`, since the row may be new), `was` in a condition, `the new @xs`
  and `the removed @xs` (the stage's Fmt gets `added` / `removed`; the invariants prompt a second
  export, `changes: (before, after, clock) => boolean`). The checker types the named forms whole
  (`TYPE`: an order on a Text or a row, a transition on a Text, a value of another choice, `from
  @A to @A`, removal of a value; `DUPLICATE` pairs; `NOTHING` for an order on a `T or nothing`) and
  refuses the change forms outside `always` (`CHANGE`, new). Checked per event, not per settled
  step: the screen driver takes the data before and after every wire (the user's event, each
  answer and event the provider settles, ticks, `on open`), the api driver per request and per
  run of recurring work; stuttering passes, a restart is not a step. A violation names the rule's
  line, the event and the rows that changed; the build and converge shrink the session (drop
  steps while it still fails) and show it as an example to paste. Random sessions weigh actions
  in rows a rule freezes (reach, then poke), converge notes declared transitions no session made,
  and fields and selects inside rows now carry their row. std.quality: `BREAKS_RULE` (a write to
  what a rule freezes with no condition on the field that picks its rows), `TRANSITION_UNPROVEN`
  (a declared pair no example makes), `SPELLING` for `only goes up`, `stays the same`, `is never
  deleted`, `used to be`, `the previous @x` (`intent fix` rewrites them); `UNCHECKED` and
  `NEVER_UNCHECKED` point to the change forms. A component's `- sentence` lines in `always` are
  now expanded (renamed) into the app, one-moment and change rules alike. The source map lists
  every `always` sentence (`always <file>:<line>`, kind `change` with its form). New apps:
  `apps/31-frozen-approvals.intent`, `apps/api/ledger-api.intent`; `apps/held-out-3/approvals.intent`
  states its promise as change rules instead of a `rules` sentence.
- v66: nothing-safety and following a reference. `T or nothing` works like Kotlin's `T?`: it is not
  a `T`, and using it where a `T` is needed (arithmetic, an order, `trimmed`, a template's hole or
  an element's value, `increase … by`, a field or state of type `T`) is an error, `NOTHING`, which
  replaces the `UNGUARDED` hint. Lookups, `the highest / lowest …` of a list and reads through a
  reference give one. It is handled by the elvis (`…, or X when there is none`, `(X when there are
  none)`, under which nothing propagates through the whole value), by smart casts that follow the
  flow (inside `if there is a @x`, after `if there is no @x { stop }`, in `else` branches, the rest
  of `… and …`, the other alternatives of `A when C, otherwise B`, an element `visible when there
  is a @x`, and after `if there is no <row> in @xs whose … { stop }` for `the highest … of` that
  list), ended by any step that may change what they are about, or by assigning it to a
  `T or nothing`. Equality is Kotlin's `==` (§9.12). A sentence the checker cannot type whole that
  reads a value that may be nothing, a lookup or a reference's row without saying what then is a
  `NOTHING` error too. A reference is **followed** (`its @ticket's @subject`, several hops,
  `the @subject of @comment's @ticket`) in the record's home list — its one state `List Ticket`, or
  the list the field names (`ticket: ref Ticket in tickets`; without one, `HOME`); each `'s` is a
  safe call, and one fallback covers the chain; through a list, missing targets are left out.
  `@x exists` / `does not exist` asks for the row (and names "that ticket"); a write through a
  reference outside such a guard is `NAV_WRITE`. A lookup of a reference's own row is a `SPELLING`
  hint that `intent fix` rewrites into navigation. The home's key is unique: seeded rows are checked
  (`DUPLICATE`), and the driver checks the app's data after every step (such apps hand over their
  data). Both targets get a lookup per reference in the generated interface (`commentTicket`,
  `ticketInTickets`; Elm `Maybe`, TypeScript `null`), the invariants stage too; the expanded spec
  notes what each sentence follows, and the source map lists it (`follows`). Nothing in JSON is
  `null`.
- v65: tests and checks for v1. Every diagnostic code is expected by a test and listed in §7 (a
  test fails when one is not). `its status is held` / `rejected` in the answer handler of a call that
  is not `effect external` through `std.actions` is an `EFFECT` error (only the agreement holds or
  rejects a call). A job (`profile job`) builds on the TypeScript target only: on Elm the build stops
  with the reason instead of making a page no host can run, and `intent build` / `intent converge`
  build a job with TypeScript. The TypeScript page of an app with `sizes` and no apis is shown
  again when the host changes the size (`intentsize`), as the other entries already were. A
  `ref X` with a default reports a missing key once, and `UNSCOPED` in a component's handler is on
  the step's own line. §7 adds `PROVIDER` and `PROFILE`, says which `INDENT` cases a file with
  braces has, and names the `NOT_YET` cases; the reference says where each of those is not in the
  language yet (a list in a table cell, a list inside a list row, examples inside a component) and
  no longer claims `NOT_YET` for restyling a bundle component; relations are `ref` fields, not
  values, and the `relations` block is gone from the block list.

- v64: from the third held-out round (expense approvals, parcel lockers): `@x reads as a decimal
  (above 0)` is a typed condition; `every @x in @xs is …`, `no two @xs have the same @f`, `no @R in
  @xs has a blank @f`, `there is no ticket in @xs whose …`, `remove from @xs every ticket whose …`
  and `every @A's @f is the @g of a b in @bs` (a relation stated as a rule) are typed; "at or before"
  and "3 or more" are one comparison; `set that ticket's @f to …` is checked. The printed spec keeps
  `on row N` of `type` and `choose`. Money, dates in JSON and the random-code gap are documented.
  The reference no longer carries this changelog or paths into this repository: it is the
  compiler's prompt, and says only what the language is.

- v63: "that ticket" / "its" must refer to a row introduced before it (`NO_ROW`), so no two compilers
  pick different rows; quality rules are pluggable rule sets (`std.quality` by default, a team's
  own module, a level per rule in `intent.project`'s `quality` block), apart from the compiler's
  built-in checks (§7).

- v62: the common operators have types (`plus`, `divided by`, `trimmed`, `read as`, `rounded`, `the
  number of`, `the sum of`, `the highest`, `is empty`, `contains`, `is a valid`, alternatives with
  `when`/`otherwise`), so values built with them are typed whole; `intent check --typed` reports how
  much of each spec is typed and lists the sentences left to judgement (§2).

- v61: references fit where they are used. The phrases the language knows (`set … to`,
  `increase`, `is`, `is above`, `'s`, `of the`, `whose`, `add … with`, `add … to`, `call … with`)
  are checked on the types of the references they relate, relations on their records (a `ref` is
  compared with its record's key only, looked up rather than read, and seeded references point at
  seeded rows); guards narrow `T or nothing`; derived values have a type from their form or a
  declared one (`name: Type = …`, `UNTYPED` when neither). The English between references stays
  free (§2).

- v60: requests from a host (OurOS).
  - A manifest per api: `uses ouros.notes as notes only listNotes, noteCreated`; using anything
    else is `UNDECLARED`; builds write `manifest.json`.
  - `rules by ai { … }`: rules an LLM wrote, kept apart from the person's (and in the source map).
  - Bounded text: `type Title = Text of length 1 to 80` (`at most`, `at least`), counted in
    characters on every target.
  - `profile job`: an app without a screen (an agent, a worker); the harness shows its state, and
    `job.mjs` exports `{ run }` for its host (§4k).
  - `sizes compact | standard`: the size a host shows the app at, read as `@size`; the example
    step `size standard` (§3b).
  - Wire names for choice values: `choice Level: Info = "info" | Urgent = "urgent"`; the harness
    translates at the edge, the spec keeps its names (§4f).
  - A held call answers `its status is held` at once, and `its status is rejected` when a person
    rejects it, so the screen shows the wait without keeping its own flag.
  - A 429 or 503 with `Retry-After` is sent again after that wait (up to 10 s).
  - In an api, state and derived values cannot be named `path`, `query` or `body` (`@body.x`).
  - §9.10 says what a row's key is: the record's key, else its place in the state list.

- v59: a review of v38–v58, for fewer ways to say one thing and no stand-ins.
  - **Keys and references.** A record's key is its field marked `key` (`key code: Text`), or else
    its field named `id`, never the first field that fits. `ref X` holds that key. The `relations`
    block (v47) is gone: the relation is said once, on the field (`ticket: ref Ticket`). Removing a
    row does not cascade (§9.12).
  - **Agreement.** `Permission`'s optional fields are `or nothing` (`per`, `upTo`, `approver`; and
    the `requester` param), not `0` or `""`. Each permission counts the calls it let through, so two
    one-time grants are two calls. A rejection drops the calls held when it is given; a later call
    is held again. The amount limit reads the param the contract names with `effect external of
    @amount`. What was let through, the held calls and the rejections survive a reload.
  - **One spelling for a lookup:** `the ticket whose …`. `where` (v53) still reads as a lookup, with
    a `SPELLING` hint that `intent fix` applies. The lookup check (v57) covers every sentence.
  - **Element properties by name (v58) are removed:** `see x.enabled is disabled` repeated
    `see x is disabled` (and `.rows`, `.value`, `.label`, `.checked` the existing checks), and the
    dot clashed with component instances (`pager.next`).
  - **Several screens (v48):** a name reused across screens is one kind of element with one
    handler (`DUPLICATE` otherwise); `sourcemap.json` and `units.json` key it by screen
    (`about/title`), and list each screen with its address.
  - **Loops:** a loop visits the rows the list had when it began (§9.13); its row's name exists only
    inside the block, does not hide an app name, and `in @xs` must be a list.
  - An undo's idempotency key is what it undoes, so undoing twice is recognised as a repeat.

- v58: element properties by name in `see` (removed in v59).

- v57: the `@` of a lookup (`the @tickets whose …`) must name a state list or a derived value.

- v56: a `select … from …` inside a list row: choosing sets that row's item's field to the option.

- v55: a `select` inside a list row sets that row's item's choice field (§9.7);
  `choose Done in status on row 1`.

- v54: a field inside a list row edits that row's item (§9.7); `type "Bread" into title on row 1`.
  A list inside a list row stays `NOT_YET`.

- v53: a lookup written with `where` is recognised (a `SPELLING` hint since v59).

- v52: a path param may be a `Date` or a `DateTime` (a `Bool`, list or record stays `NOT_YET`).

- v51: `import bundle.Name as Alias` renames records, choices and refined types too, with their
  references inside the bundle, so two bundles that declare one name can be used side by side.

- v50: three more `steer` faults: `slow` (a retry while the first attempt still runs, answered
  409 in progress), `restart after effect` (the service restarts between the effect and the answer)
  and `expire keys` (a retry after the keys expired runs again).

- v49: `ticket: ref Ticket`, a field holding another record's key (the key: §3, since v59).

- v48: a name is unique within a screen; two screens may reuse one, with one handler.

- v47: the `relations` block (removed in v59: `ref` says it on the field).

- v46: `@path.x` / `@query.x` / `@body.x` in an endpoint's step name a request param, told apart
  from a field with the same name.

- v45: agreement, four eyes: `fourEyes` and `requester`; a permission the requester granted
  themselves does not cover the call.

- v44: a screen can use platform functions, on both targets (a platform that runs in the harness
  stays for services).

- v43: agreement, permissions with bounds: `agree` is a list of `Permission` records.

- v42: agreement, pending: a call with no standing permission is held for approval; approving
  sends it with its original key, rejecting drops it.

- v41: `list x of Text` (or another plain type) shows each value as a row.

- v40: agreement, first slice: `through std.actions` gates a screen's external calls; the
  emergency stop answers at once with the reason.

- v39: loops as structure: `for each @x in @xs where <condition> { … }` in a handler, an endpoint
  or an `every` block.

- v38: undo on the calling side: `undo @alias.endpoint` calls the `undone by` endpoint with its
  arguments from the original call's answer.

- v37: platform functions: `platform <name>` with `function f(x: T): R` and examples, implemented by
  the installation (`runtime/ts/platform/`); `std.crypto.sha256`, `intent.tools.check`;
  `apps/api/specs-api.intent` records what it computes, never what a sender claims.

- v36: several screens: `screen <name> "<path>"` with `path x: T`, `go to @screen with …`,
  `go back`, `on open <screen>`; `open`, `go back`, `see screen`, `see path` in examples. The harness
  owns the route and the history (the address after `#` in the browser).

- v35: from building a registry with Intent: the project is where the command runs (never the
  installation by accident), and `std.*` comes from the installation; a service layer's param can
  be bound to the app's state (`keys = apiKeys`), and its records are the app's; `@newToken`, a
  fresh secret per request (`apps/api/members-api.intent`: sign-up); `public` entries by prefix
  and method in `std.http.apiKey`; lists and records as `call` arguments; `\n` and `\t` in
  strings; `NOT_YET` for lists of plain values; fewer false `UNMARKED` / `UNCHECKED` hints.

- v34: effectively once. Services recognise a repeated request by its idempotency key (IETF
  draft, Stripe): the same answer again, 422 for another request, 400 without a key for `effect
  external`, kept 24 hours with the stored state. Screens send a key per call and send it again on a
  lost answer, 5xx or 429 (three attempts in all); an external call with no answer is `unknown`.
  `steer <api> …` in examples and random sessions; api sessions deliver keyed requests twice.

- v33: effects on contract endpoints: `effect external` and `undone by <endpoint> with …`; the
  checker (`EFFECT`, `PIVOT`); effects per handler in the source map. `lib/pay` (payments: charge,
  refund, receipt) and `apps/api/payments-api.intent`. The harness part follows
  `docs/design/effects.md`.

- v32: `stored` state fields survive a restart (a screen keeps them in the browser, an api in a
  data file); `restart` in examples, also in random sessions, and a check that stored fields come
  back unchanged. The app hands over `data` and a `restore` for them (generated interface).

- v31: `- sentence` lines in `always`: invariants over the data, checked after every step by a
  separately compiled check; the app hands over its data (`Data`); `UNCHECKED` hint for rules that
  read like invariants; `UNGUARDED` hint when a `T or nothing` value is used without saying what
  happens when there is none (the helpdesk's drawer now says it).

- v30: `T or nothing` for a value that may be absent (was `Maybe T`, which still reads); the
  helpdesk's "0 for none" became `Int or nothing`.

- v29: control words are structure: `if <condition> { … } else if … { … } else { … }`, `answer …`
  (ends an endpoint), `stop` (ends a handler). Unreachable steps and endpoints that do not answer
  on every path are errors; prose "and stop" / "otherwise" gets a hint.

- v28: time: `Date` and `DateTime` types and literals, `@today` and `@now` in sentences,
  `examples start at …`, `wait 1d` moves the clock in tests, date helpers in Fmt (the same in
  every target), and `every 15m { … }` recurring work in apis.

- v27: traceability: checker errors point at the step's own line; `see x.body… = value` must
  be a value the field can hold; the source map covers endpoints, steps, events, layers, rules
  and examples; `INTENT_TRACE=1` makes every api answer name its spec line.

- v26: import what you use: names in a file's sentences and declarations must come from the
  file or from a spec it names itself (`import`, `uses`, `implements`, `extends`).

- v25: references in sentences are marked with `@` (`@draft`, `@Item`, `@pager.visible`), also
  inside components (was `{page}`); unknown `@names` are errors, unmarked names a hint.

- v24: blocks with braces (`screen { … }`), the canonical form; files without braces are still
  read by indentation. `intent fmt` lays a file out in braces. The compiler reads braces.

- v23: a client's layers: `before every call` in a layer, `through <layer>` under `uses` with
  params bound to state or literals (`std.http.sendKey`); `given` in a layer's examples;
  `every endpoint answers 401 Problem` in contracts; a base URL per api in the browser
  (`api.<alias>`); event streams in tests only reach a screen the provider's layers let through.

- v22: events: `event name: Type` in contracts and apis, `publish x with …` in endpoint steps,
  `see x.body…` / `see x is absent` on what a call published, `on event <alias>.<event>` in
  screens, another client's `call <alias>.<endpoint>` in a screen's examples; Server-Sent
  Events at `/events`. The checker checks `see x.body.<path>` against the answer types.

- v21: layers (`layer`, `param`, `provides`, `before every request`, `after every answer`,
  `examples with`) and `use <name> = <layer>` in api apps; `std.http.secure`, `std.http.cors`
  and `std.http.apiKey`; request and answer headers in api examples (`call … with header h =
  …`, `see x.header.h`), raw `request` steps and `is absent`.
  How it was first built and measured (this passage stood in README.md until language 3; later
  the form was `layer cors = std.http.cors`, and it is `behind(cors, std.http.cors) { … }` now):
  `apps/api/desk-api.intent.dsl` ran behind all three layers, and what an agent may do depended on
  the caller. All three layers and the desk API built on the first attempt and were twin-verified.
  Random sessions reached every status the spec names (401, 403, 404, 409 and the successes). Eight
  planted bugs (any origin allowed, keys matched ignoring case or spaces, a forgotten public path, a
  missing header) were each caught by a layer's own examples. On a rebuild, the twin probe found a
  real gap in the CORS spec: does a header sent with an empty value count? One compiler treated
  `access-control-request-method: ""` as a preflight and the other did not. The spec now says a
  blank header counts as absent, with an example. The same run exposed an off-by-one in the
  ambiguity report for api and layer sessions (it stopped one request before the request that
  differed), which is fixed.

- v20: screens call APIs through contracts: `uses <contract> as <alias>` (with `tested with
  "<provider spec>"`), `call <alias>.<endpoint> with …` in handlers, `on answer <alias>.<endpoint>`
  and `on start`. Examples run against the real provider build, settled after every step.

- v19: refined types (`type Email = Text matching /…/`, `type Age = Int from 0 to 150`) with
  generated checks for every target, checked seed data and api validation; `std.text`.
- v18: contracts: `contract`, `answers <status> [Type]`, `implements`, endpoints by name only in
  the implementation, `Problem`; checked by the checker, the TypeScript compiler (typed
  handlers) and at run time; `intent client`; `{endpoint.body.x}` in `call` arguments.
- v17: the api profile (`profile api`, `endpoint`, `call` / `see x.status|body…`), with a
  TypeScript/Node harness; the same domain bundle serves a screen and an API.
- v16: the UI vocabulary is a profile spec (`lib/profile/ui.intent`): element kinds, what they
  show, their verbs, presentations and meanings; the checker reads it (docs/design/profiles.md).
- v15: projects: `intent.project` (`registry`, `requires`), `intent install` with minimal
  version selection, `intent publish` with computed versions (names + demo behaviour).
- v14: numeric checks (`is at least|at most|above|below`) and per-row checks
  (`see every row of <list>: …`), in `always` and in examples.
- v13: refinement: `extends`, `override`, `add to … after …`, `drop`; base proofs run on the
  refining spec; overrides fingerprinted in `intent.lock` (`BASE_CHANGED`).
- v12: `empty` presentation; a select's `""` is a placeholder, never an option; template holes
  and display formats documented; `language vN` line; the lock pins the language and model;
  `SHADOWED` warning; header/toolbar grouping; a screen without a sidebar is one
  centered column; plain sections stack; table columns size themselves.
- v11: `visible when` and `look` on `use`; `as` on its own line; handler idioms (`and stop`,
  `otherwise`, `its`); reserved names listed and narrowed (domain words like `Event` are free;
  the generated message type is now `Msg`); `std.list.Pager` never shows a page past the end.
- v10: modules: `bundle`, `import`, `intent.lock`; behaviour components (`param`, `state`,
  `derive`, `screen`, `on`, `always` inside `component`; `use x = Component`); end-of-line
  comments are notes; `search` fields defined (placeholder label, fixed width).
- v9: components with a base presentation (`component X as card "…"`).
- v8: sections inside list rows (component cards); `NOT_YET` instead of hard "unsupported";
  layout defaults: spec order, button rows, sidebar footer.
- v7: no language change; the harness gained the Kit (class recipes derived from `design`).
- v6: `snapshot "…"` visual checkpoints; the look shows only what the spec names.
- v5: styling: `design`, `component`, `as <presentation>`, `look`, `progress`, choice labels,
  label + value on `progress`.
- v4: `always` invariants, `has at most/at least N rows`.
- v3: `on row with "…"` in examples, `Fmt.decimal`.
- v2: `table` seed data, `select … from list.field`, rounding vocabulary (`Fmt.roundTo`, …).
- v1: records, choices, state, screen, events, examples, §9 defaults.
