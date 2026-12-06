# Intent: how a spec is written

An Intent spec has one syntax rule: **every statement is a keyword called with values, and a block if
it has parts**. It is written in [dsl-lang](https://dsl-lang.io) (the syntax of Kotlin, nothing
more), in a file named `<name>.intent.dsl`, and one schema says which keyword may stand where:
`.dsl/intent.json`. This is language 2; a spec says so with `language(2)`.

This page is how a spec is written. What it means (the defaults, the checks, what a sentence may
say) is `docs/LANGUAGE.md`, which shows each construct in the form the compiler lowers a spec to
(§4 below).

```intent
app(Counter) {
    purpose("Count clicks.")
    language(2)

    state {
        has(count, Int, 0)
    }

    screen {
        text(count)
        button(add, "+1")
        button(reset, "Reset") {
            enabledWhen("@count is above 0")
        }
    }

    on(click, add) {
        step("increase @count by 1")
    }

    on(click, reset) {
        step("set @count to 0")
    }

    example("counting") {
        click(add)
        click(add)
        see(count, 2)
        click(reset)
        see(count, 0)
        see(reset, disabled)
    }
}
```

## 1. The rules

There are seven, and they hold for every keyword.

1. **A statement is `keyword(values) { block }`.** The parentheses go when there is nothing in them
   (`state { … }`, `goBack`), the block when it has no parts. One statement per line.
2. **A spec is one statement**: `app`, `bundle`, `contract`, `layer` or `platform`, with everything
   else in its block. `purpose("…")` comes first in it, then `language(2)`.
3. **What you name is a bare name**: an element, a record, a field, a type, a choice's value
   (`add`, `Ticket`, `std.list.Pager`, `pager.next`). A part that is not a name goes in backticks:
   `` header.`x-api-key` ``, `` `audit[1]`.caller ``.
4. **What you say is a string**: a label, a purpose, a path, and every sentence (`step`, `if`,
   `visibleWhen`, `let`, `rule`, …). Inside a sentence, `@name` refers to something of the spec, as
   in language 1, and a text stands between single quotes: `step("set @toast to 'Reply sent'")`.
5. **The first values say what and which; an option has a name**: `type("Milk", into = draft)`,
   `see(title, "Milk", row = 1)`, `list(shown, of = Item)`, `section(sidebar, as = sidebar)`,
   `text(total, is = "the sum of @amount over @lines")`, `forEach(t, in = tickets, whose = "…")`.
6. **Types and values are written as calls**, never with their own punctuation:

   | | language 2 | language 1 |
   |---|---|---|
   | a list | `List(Ticket)` | `List Ticket` |
   | a value or nothing | `Maybe(Date)` | `Date or nothing` |
   | a map by text keys | `Map(Text)` | `Map Text` |
   | a reference | `ref(Person, in = people)` | `ref Person in people` |
   | an empty list, a list | `listOf()`, `listOf("a", "b")` | `[]`, `["a", "b"]` |
   | a record | `recordOf(name = "Ann", age = 41)` | `{ name: "Ann", age: 41 }` |
   | a date, a date and time, an instant | `date("2026-03-01")` | `2026-03-01` |
   | below zero | `minus(5)` | `-5` |
   | nothing | `nothing` | `nothing` |
   | a duration | `30m`, `2h`, `1d` | `30m`, `2h`, `1d` |
   | a number compared (in `see`) | `atLeast(0)`, `atMost(5)`, `above(0)`, `below(9)`, `not(3)` | `>= 0`, `<= 5`, `> 0`, `< 9`, `!= 3` |

7. **Rows are statements too.** A table of start values is `columns(…)` and a `row(…)` per row:

   ```
   has(tickets, List(Ticket)) {
       columns(id, subject, status)
       row(1, "Cannot log in", Open)
       row(2, "Invoice missing", Solved)
   }
   ```

Comments are `//` to the end of the line and `/* … */`.

## 2. The schema

`.dsl/intent.json` is the whole grammar: for each keyword, the keywords its block may hold
(`block`), which of them must be there (`required`), which may stand only once (`single`), the kind
of its positional values (`arguments`) and a description with an example. It is a dsl-lang schema,
so the dsl-lang language server completes and checks a spec against it as you type, and the
compiler checks a spec against the same schema before it reads one word.

- `intent schema` prints it; `intent schema --write` writes `.dsl/intent.json` in a project.
- The schema is made from `compiler/dsl/schema.ts`; `npm test` keeps the two the same.
- What the schema cannot say (the options a keyword takes, the order of `purpose` and `language`,
  the shape of a sentence) the compiler checks, with the file and line.

## 3. The keywords

### A spec and its header

| keyword | as in | what it is |
|---|---|---|
| `app` | `app(Name) { … }` | An app: its data, its screens or endpoints, what happens, and the examples that prove it. |
| `bundle` | `bundle(area.name) { … }` | A library: records, choices, types, components and a design that other specs import. |
| `contract` | `contract(area.name) { … }` | What goes over the wire of an api, never how: types, endpoint signatures with their answers, events and examples. |
| `layer` | `layer(area.name) { … }` | What wraps every request of an api, or every call of a client. |
| `platform` | `platform(area.name) { … }` | Functions the installation implements: their signatures, the records they take and give, and examples. |
| `purpose` | `purpose("What it is for.")` | What the spec is for, in a sentence. Comes first in the block. |
| `language` | `language(2)` | The lowest language version the spec needs. |
| `profile` | `profile(api)` | The vocabulary of the app: `ui` (the default), `api` or `job`. |
| `import` | `import(std.list) or import(std.list.Pager, as = TicketPager)` | A bundle, or one name of it. |
| `extends` | `extends(support.helpdesk)` | The published app this spec refines. |
| `implements` | `implements(support.ticketsApi)` | The contract this api implements. |
| `uses` | `uses(support.ticketsApi, as = tickets, only = listOf(listTickets, ticketCreated)) { … }` | A contract this app calls, and the name it calls it by. |
| `testedWith` | `testedWith("apps/api/tickets.intent")` | The spec of the provider the examples run against. |
| `through` | `through(std.http.key) { set(key, apiKey) }` | The client's layer every call goes through. |

### An api: endpoints, events, access

| keyword | as in | what it is |
|---|---|---|
| `behind` | `behind(cors, std.http.cors) { set(origins, "https://desk.example") }` | A layer this api runs behind, by the name the spec gives it. |
| `set` | `set(name, value) or set(name) { columns(…) row(…) }` | The value of a param: one value or more, a state field, or the rows of a list. |
| `sizes` | `sizes(Compact, Standard)` | The sizes a host shows the screen at, the default first. |
| `examplesStartAt` | `examplesStartAt("2026-01-05 09:00")` | The clock at the start of every example. |
| `clock` | `clock(1s)` | How often the app's clock ticks. |
| `every` | `every(15m) { step("…") }` | Recurring work of an api. |
| `everyEndpoint` | `everyEndpoint { answers(401, Problem) }` | What any endpoint may answer. |
| `event` | `event(ticketCreated, Ticket)` | Something an api announces, and what it carries. |
| `endpoint` | `endpoint(createTicket, POST, "/tickets") { … }` | An endpoint: its params, its answers and what happens. Without method and path, the signature comes from the contract. |
| `path` | `path(id, Int)` | A param in the path of an endpoint or a screen. |
| `query` | `query(status, Status)` | A param in the query of an endpoint. |
| `body` | `body(subject, Text)` | A param in the body of an endpoint. |
| `answers` | `answers(201, Ticket)` | A status the endpoint may answer, and the type of its body. |
| `returns` | `returns(List(Ticket))` | What the endpoint gives when all goes well. |
| `effect` | `effect(external) or effect(external, of = amount)` | The endpoint reaches outside the system: money, mail, another company's service. |
| `undoneBy` | `undoneBy(refund, payment = "@charge.body.id")` | The endpoint that takes this one's effect back. |
| `access` | `access { roles(grants) rule("an @Agent may call @myTickets") }` | Who may call which endpoint and hear which event. |
| `roles` | `roles(grants)` | The state list that holds who has which role. |
| `rule` | `rule("no two @tickets have the same @id")` | A sentence that always holds: over the data in `always`, for the reader in `rules`, of who may do what in `access`. |

### Data

| keyword | as in | what it is |
|---|---|---|
| `refined` | `refined(Email, Text, matching = "^.+@.+$")` | A base type with a rule: `matching`, `minLength`/`maxLength`, `count` with `alphabet` or `chars`, `min`/`max`. |
| `record` | `record(Ticket) { key(id, Int) has(subject, Text) }` | A record and its fields. |
| `key` | `key(id, Int)` | The field another record's `ref` holds. |
| `has` | `has(name, Type, default)` | A field of a record, or a value of the state (which needs its default); with a block, its rows. |
| `stored` | `stored(theme, Theme, Light)` | A value of the state that is kept between visits. |
| `columns` | `columns(id, subject)` | The fields the rows below give, in order. |
| `row` | `row(1, "Cannot log in")` | One row: a value for each column. |
| `choice` | `choice(Status, Open, Pending, Solved) or choice(Sort, Newest("Newest first"), Oldest("Oldest first", wire = "old"))` | A value that is one of a few names, each with its label and wire name if it has one. |
| `union` | `union(Schedule, Daily, Weekly, by = kind)` | A value that is one of several records, told apart by a tag field on the wire. |
| `state` | `state { has(count, Int, 0) }` | What the app remembers. |
| `derive` | `derive { let(shown, "the @items that are not @done") }` | Values that follow from the state. |
| `let` | `let(name, "sentence") or let(total, Decimal, "sentence")` | A derived value: a sentence, and its type if you want it checked. |

### Design and components

| keyword | as in | what it is |
|---|---|---|
| `design` | `design { look("…") color(brand, indigo) font(sans) }` | The design of the app. |
| `look` | `look("A calm, modern admin.")` | How it looks, in words. |
| `color` | `color(brand, indigo)` | A palette for a role: brand, neutral, accent, success, warning, danger, info. |
| `font` | `font(sans)` | sans, serif or mono. |
| `radius` | `radius(large)` | none, small, medium, large, xl or full. |
| `density` | `density(comfortable)` | compact, comfortable or spacious. |
| `component` | `component(StatCard, "A small label above a large number.", as = card) or component(Pager) { param(…) state { } screen { } … }` | A look for elements (`as = StatCard`), or with params and blocks a piece of behaviour an app uses. |
| `param` | `param(size, Int, default = 5, doc = "Rows per page")` | A param of a component or a layer. |
| `examplesWith` | `examplesWith { set(size, 2) }` | What the examples run with: the params, and for a component also sample records and choices, the state of its host and its slots. |

### The screen

| keyword | as in | what it is |
|---|---|---|
| `screen` | `screen { … } or screen(ticket, "/tickets/{id}") { path(id, Int) … }` | What is on screen. An app with several screens gives each a name and a path. |
| `heading` | `heading("Today")` | A heading. |
| `text` | `text(count), text(left, "{number of @items not @done} left") or text(total, is = "the sum of …")` | Shows a value: the state or derived value of its name, a template, or a sentence. |
| `field` | `field(draft, "New item")` | A field the user types in: it edits the state of its name. |
| `button` | `button(add, "Add")` | A button. |
| `checkbox` | `checkbox(done, "Done")` | A checkbox: it edits the Bool of its name. |
| `select` | `select(filter, "Show") or select(assignee, "Assignee", from = people.name)` | A choice among values: those of the choice of its state, or of a field of a list. |
| `progress` | `progress(share, "Solved", is = "the share of …")` | A number shown as progress, 0 to 100. |
| `list` | `list(shown, of = Item) { … }` | A row per item, with the elements of a row in its block. |
| `section` | `section(sidebar, as = sidebar) { … }` | A group of elements. |
| `use` | `use(pager, Pager) { set(items, sorted) }` | A component on this screen, by the name the app gives it. |
| `fill` | `fill(body) { field(reason, "Reason") }` | The app's own elements for a slot of the component. |
| `slot` | `slot(body, "What the dialog asks.")` | A place in a component's screen that the app fills with its own elements. |
| `visibleWhen` | `visibleWhen("@shown is empty")` | The element is there only when this holds. |
| `enabledWhen` | `enabledWhen("@draft is not blank")` | The button can be clicked only when this holds. |
| `tone` | `tone(danger) or tone(danger, when = "@stock is below 5")` | What the element's state means: neutral, muted, info, success, warning or danger. |

### What happens

| keyword | as in | what it is |
|---|---|---|
| `on` | `on(click, add) { step("…") }` | What happens when the user acts on an element, when the clock ticks, when a screen opens, or when an answer or an event arrives. |
| `step` | `step("increase @count by 1")` | One thing that happens, in a sentence. A text in it stands between single quotes. |
| `if` | `if("@draft is blank") { … }` | The steps in its block happen only when this holds. |
| `elseIf` | `elseIf("@count is above 9") { … }` | Right after an `if`: otherwise, when this holds. |
| `else` | `else { … }` | Right after an `if`: otherwise. |
| `forEach` | `forEach(ticket, in = tickets, whose = "@status is @Open") { … }` | The steps in its block happen for every item of the list. |
| `answer` | `answer("201 with the new @Ticket")` | What an endpoint answers. |
| `stop` | `stop` | Nothing more happens. |

### Rules

| keyword | as in | what it is |
|---|---|---|
| `always` | `always { see(shown, rows = atMost(5)) rule("…") }` | What holds after every step: checks of the screen, and sentences over the data. |
| `rules` | `rules { rule("…") }` | What the reader has to know. `rules(by = ai)` are an LLM's. |

### Layers and platforms

| keyword | as in | what it is |
|---|---|---|
| `beforeEveryRequest` | `beforeEveryRequest { … }` | What a layer does before the api sees a request. |
| `afterEveryAnswer` | `afterEveryAnswer { … }` | What a layer does to every answer. |
| `beforeEveryCall` | `beforeEveryCall { … }` | What a client's layer does to every call that goes out. |
| `provides` | `provides(caller, Text)` | A value a layer hands to the api behind it. |
| `actsAs` | `actsAs(header = keyHeader, secret = secret, in = keys, owner = owner)` | How a test acts as a caller: the header it sends, and the key that is theirs. |
| `function` | `function(sha256, Text, text = Text)` | A function of a platform: its name, what it gives, and its params. |

### Refinement

| keyword | as in | what it is |
|---|---|---|
| `override` | `override { button(send, "Send now") }` | Replaces one thing of the base: an element, a derived value, a state value, a handler or a component. |
| `addTo` | `addTo(inbox, after = filters) { … }` | Adds elements to a section of the base. |
| `dropElement` | `dropElement(export)` | Leaves an element of the base out. |
| `dropExample` | `dropExample("exporting")` | Leaves an example of the base out. |
| `dropHandler` | `dropHandler(click, export)` | Leaves a handler of the base out. |

### Examples

| keyword | as in | what it is |
|---|---|---|
| `example` | `example("adding an item") { … }` | A session that proves the spec: what the user does, and what is there to see. |
| `type` | `type("Milk", into = draft)` | The user types into a field. |
| `click` | `click(add) or click(remove, row = 1)` | The user clicks. |
| `toggle` | `toggle(done, row = 1)` | The user flips a checkbox. |
| `choose` | `choose(Open, in = filter)` | The user chooses a value of a select. |
| `press` | `press(Escape) or press(Escape, in = ask)` | The user presses a key. |
| `open` | `open("/tickets/3")` | The user opens an address. |
| `goBack` | `goBack` | The user goes back. |
| `restart` | `restart` | The app starts again: what is `stored` is still there. |
| `snapshot` | `snapshot("inbox")` | A picture of the screen, by name. |
| `size` | `size(Compact)` | The host shows the screen at this size. |
| `tick` | `tick or tick(3)` | The clock ticks. |
| `wait` | `wait(30m)` | Time passes. |
| `see` | `see(count, 2), see(add, disabled), see(stock, atLeast(0)), see(shown, rows = 3) or see(title, "Milk", row = 1)` | What is there to see: a value, a state, a number compared, a number of rows or a tone; `row =` names the row, `every =` checks every row of a list. |
| `call` | `call(createTicket, subject = "Printer", priority = Urgent) or call(solveTicket, as("Ann"), id = 4)` | A call of an endpoint (or a platform's function) with its params. |
| `given` | `given(key, "")` | In a layer's example: a param's value from here on. |
| `request` | `request(OPTIONS, "/tickets", header(origin, "https://desk.example"))` | A raw request. |
| `steer` | `steer(tickets, loseAnswer) or steer(tickets, fail, 2)` | Makes an api misbehave: loseRequest, loseAnswer, duplicate, slow, restartAfterEffect, expireKeys, fail. |
| `steerRandom` | `steerRandom(PickupCode, "123456"), steerRandom(shuffle, keeps) or steerRandom(pick, 2)` | The next draws: a type's values, a shuffle's order, a pick. |

## 4. The compiler's form, and language 1

- **The compiler's form.** A spec is lowered, line for line, to the form the compiler checks and the
  model reads: `has(count, Int, 0)` in `state` is `count: Int = 0`, `step("increase @count by 1")`
  is `- increase @count by 1`, `see(count, 2)` is `see count = 2`. `intent expand` prints a spec in
  that form, `docs/LANGUAGE.md` describes it, and a checker message quotes it, on the line of the
  `.intent.dsl` file that the statement stands on. It is not a form to write a spec in: only what
  `intent expand` printed reads back.
- **Language 1** was that form as the language: files `<name>.intent`. It is no longer read. `intent
  upgrade app.intent` writes `app.intent.dsl` next to it; `--replace` also removes the old file,
  `--check` only says what would change, `--stdout` prints it. The rewrite is kept only when it
  reads back as the same spec; otherwise nothing is written and the line is named. A spec from
  before language 1 goes through `intent fix` first.
- `language(2)` is all a spec says of its version: what 1.1 added (`Map`, `Instant`, `union`, `Json`)
  is part of it.
- Not in dsl-lang: profiles (`lib/profile/`) and themes (`theme x { "…" }`), which are not specs and
  keep their own form.
