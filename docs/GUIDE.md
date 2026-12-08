# Intent by example

This guide walks through the language with real specs from this repository, from a counter
to a screen that signs in to an API and follows changes made by other people. Every snippet
is taken from a file that passes the checker; the file name is given with each one.

The full reference is [`LANGUAGE.md`](LANGUAGE.md): how a spec is written, what it means, and
every keyword (its §10). It is complete but dense, because it is also what the compiler reads. Read
this guide first.

## The idea in one minute

You write **what an app must be**: its data, its screen, what happens when someone clicks,
the rules that always hold, and examples that prove it. You never write the code.

```
spec (.intent.dsl)  →  harness + LLM  →  app (TypeScript)
                            ↑
                examples, rules and twin builds keep it honest
```

- **The harness** generates everything that needs no judgement: the types, the screen
  rendering, the wiring, the test driver.
- **The LLM** writes only the logic: what each click does, what each endpoint answers.
- **Your examples** are run against every build. A build that fails one is repaired or rejected.
- **Twin builds:** every new spec is compiled twice. The second compiler deliberately picks a
  different reading wherever your text leaves room. If the two apps behave differently, the
  build stops and tells you which sentence was ambiguous, and what to add.

So the same spec gives the same app, and a vague spec is caught instead of guessed.

---

## 1. A first app: a counter

`apps/01-counter.intent.dsl`, complete:

```intent
app(Counter) {
    purpose("Count things up and down, never below zero.")
    language(3)

    state {
        has(count, Int, 0)
    }

    screen {
        text(count)
        button(down, "−") {
            enabledWhen("@count is above 0")
        }
        button(up, "+")
        button(reset, "Reset")
    }

    on(click, up) {
        step("increase @count by 1")
    }

    on(click, down) {
        step("decrease @count by 1")
    }

    on(click, reset) {
        step("set @count to 0")
    }

    example("counting up and down") {
        click(up)
        click(up)
        see(count, 2)
        click(down)
        see(count, 1)
    }

    example("never below zero") {
        see(down, disabled)
        click(up)
        see(down, enabled)
        click(down)
        see(count, 0)
        see(down, disabled)
    }
}
```

Reading it top to bottom:

- **Every statement** is a keyword called with values, and a block if it has parts:
  `keyword(values) { block }`. One statement per line, four spaces of indent. The whole spec is
  one statement, `app(Counter) { … }`, with everything else in its block.
- **Blocks** open with `{` at the end of a line and close with `}`. What is inside belongs to
  that line: the steps of a handler, the modifiers of a button, the rows of a list.
- **What you name is a bare name** (`count`, `up`); **what you say is a string**: a label, a
  purpose, and every sentence. Inside a sentence, **`@`** marks a name from the spec: `@count` is
  the state, the rest of the sentence is plain English. A text inside a sentence stands between
  single quotes: `step("set @toast to 'Saved'")`.
- **`app`** gives the app a name, and **`purpose`** says what it is for. It comes first in the
  block, and the compiler reads it too.
- **`language(3)`** says which language the spec is written in, and comes right after the
  purpose. Language 3 is the one the compiler reads; what a spec means in it is stable
  ([`STABILITY.md`](STABILITY.md)).
- **`state`** is what the app remembers: `has(name, Type, start value)`.
- **`screen`** lists what the user sees. `text(count)` shows the state `count`. A button has a
  name (`down`) and a label (`"−"`). `enabledWhen("…")` is a condition, written as a sentence.
- **`on(click, up)`** says what a click does. Each `step("…")` is one step, in plain English,
  using the names you declared. Choices are structure: `if("<condition>") { … }`, followed by
  `elseIf("…") { … }` or `else { … }`, and `stop` ends a handler early.
- **`example`** is a test: steps a user takes (`click`, `type`, `choose`, `toggle`) and what
  they then see (`see(…)`). Every example starts from the initial state.

Names matter: `data-el="down"` is on the button in the running app, so anything you point at
in the app leads back to its line in the spec.

## 2. Lists, records, choices and derived values

`apps/02-todo.intent.dsl`:

```intent
app(Todo) {
    purpose("A short list of things to do today.")
    language(3)

    record(Item) {
        has(title, Text)
        has(done, Bool, false)
    }

    choice(Filter, All, Open, Finished)

    state {
        has(items, List(Item), listOf())
        has(draft, Text, "")
        has(filter, Filter, All)
    }

    derive {
        let(shown, "the @items that match @filter: @All shows every item, @Open the @items not @done, @Finished the @items that are @done")
    }

    screen {
        heading("Today")
        field(draft, "New item")
        button(add, "Add") {
            enabledWhen("@draft is not blank")
        }
        select(filter, "Show")
        list(shown, of = Item) {
            checkbox(done)
            text(title)
            button(remove, "Delete")
        }
        text(empty, "Nothing here") {
            visibleWhen("@shown is empty")
        }
        text(remaining, "{number of @items not @done} left")
    }

    on(click, add) {
        if("no item in @items has the same @title as @draft (both trimmed, ignoring case)") {
            step("add an @Item with @title = @draft trimmed to the end of @items")
        }
        step("clear @draft")
    }

    on(click, remove) {
        step("remove that item from @items")
    }

    example("finishing and filtering") {
        type("Milk", into = draft)
        click(add)
        type("Bread", into = draft)
        click(add)
        toggle(done, row = 1)
        see(done, checked, row = 1)
        see(remaining, "1 left")
        choose(Open, in = filter)
        see(shown, rows = 1)
        see(title, "Bread", row = 1)
    }
}
```

- **`record`** is a kind of thing with fields; **`choice`** is a closed set of values.
- **`derive`** names a value that is computed from state, never stored. `shown` is always
  "the items that match filter".
- **`list(shown, of = Item)`** shows one row per item. The elements in its block (`checkbox(done)`,
  `text(title)`, `button(remove, …)`) appear in every row. In a row's handler, "that item" is the
  row's item.
- Some behaviour is **built in**: typing into `field(draft, …)` sets `draft`, choosing in
  `select(filter, …)` sets `filter`, and toggling `checkbox(done)` flips that item's `done`.
- **Templates** such as `"{number of items not done} left"` are exact: every character outside
  the braces is kept.
- **`visibleWhen`** hides an element. Examples check it with `see(empty, hidden)`.
- Rows are addressed in examples by number (`row = 1`) or by what they show
  (`row = "Milk"`).

## 3. Rules that always hold

An example checks one path. An **`always`** rule is checked after *every* step of many random
sessions (40 sessions of 25 steps per build). From `apps/09-board.intent.dsl`, a kanban board with at most three cards in
progress:

```
always {
    see(doing, rows = atMost(3))
}
```

If a build lets a fourth card in, the harness finds the session that does it and hands the
steps back to the compiler to repair. Numeric checks work too, on every row of a list
(`apps/07-shop.intent.dsl`):

```
always {
    see(left, atLeast(0), every = products)
    see(qty, atLeast(1), every = cart)
}
```

Anything else that must always hold about the data, across rows or against the clock, is a
sentence, a `rule` (`apps/17-habits.intent.dsl`):

```
always {
    see(streak, atLeast(0), every = habits)
    rule("no two @dones have the same @habit and the same @day")
    rule("no @Done has a @day after @today")
}
```

A separate compiler stage turns these sentences into checks, once per spec, apart from the
app's code, so the app's compiler cannot bend a check to its own reading. Every build runs them
after every step. A sentence in `rules` is only guidance; the checker points out rules that read
like they should be in `always`.

Some rules are about what a step may *change*. They have fixed forms the harness checks itself,
comparing the data before and after every step (`apps/31-frozen-approvals.intent.dsl`):

```
always {
    rule("an @Expense whose @status was @Approved never changes")
    rule("an @Expense's @status only changes from @Pending to @Approved or @Rejected")
    rule("an @Expense is never removed")
}
```

## 4. Reuse: bundles, components and a design

Specs reuse specs. A **bundle** is a library under `lib/`. A bundle can offer a pager as a
**behaviour component**. Its first block is its **contract**: what an app gives it
(`param`), reads from it (`provides`), asks of it (`operation`), and which elements examples may
drive (`screen`). What follows is its body: its own state, screen and handlers, which nothing outside
it can reach.

```intent
bundle(my.list) {
    purpose("Showing long lists in pieces.")
    language(3)

    component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
        contract {
            param(items, List(T), "the list to show one page at a time: a state or derived list")
            param(size, Int, "how many rows a page has", default = 5)
            provides(visible, List(T), "the items on the page that is shown")
            operation(goTo, "shows that page, or the last page when there are fewer") {
                param(page, Int)
            }
            screen {
                text(pageInfo)
                button(previous)
                button(next)
            }
        }
        state {
            has(page, Int, 1)
        }
        derive {
            let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, "the smaller of @page and @pageCount")
            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
        }
        screen {
            text(pageInfo, "Page {current} of {pageCount}")
            button(previous, "Previous", as = secondary) {
                enabledWhen("@current is above 1")
            }
            button(next, "Next", as = secondary) {
                enabledWhen("@current is below @pageCount")
            }
        }
        operation(goTo) {
            step("set @page to the given @page")
        }
        on(click, previous) {
            step("set @page to @current - 1")
        }
        on(click, next) {
            step("set @page to @current + 1")
        }
    }
}
```

An app imports the bundle and places the component with `use`, binding its params with `set`
(`apps/12-helpdesk-bundled.intent.dsl`):

```
    import(ui.admin)
    import(std.list)
    import(std.feedback)
    import(support.tickets)
…
                use(pager, Pager) {
                    set(items, sorted)
                    set(size, 5)
                }
```

The app reaches the pager through its contract: a list shows `@pager.visible`, a handler says
`step("call @pager.goTo with page = 1")`, and an example says `click(pager.next)` and
`see(pager.pageInfo, "Page 2 of 2")`. `@pager.page` is the pager's own: writing it is a `SEALED`
error that names the operation to call instead.

The pager proves itself in its own contract: after the ports it holds
`always { see(visible, rows = atMost(size)) }` and examples such as "never past the last page", written
with `given(items, listOf(1, 2, 3))`, `call(goTo, page = 1)` and `see(visible, listOf(1, 2))`. They
name only what the contract has, so they hold for every way the pager could be built. Nobody writes
the app they run in: `intent expand lib/std/list.intent.dsl --host Pager` shows the one the compiler
wrote, and `intent build lib/std/list.intent.dsl` builds and verifies it.

**A contract in a file of its own.** The standard library's pager goes one step further, so that a
second library can take its place. Its contract is a file, `lib/std/pager.intent.dsl`: the same lines
a `contract` block holds, at the top of `contract(std.pager, of = T) { … }`. The component in
`lib/std/list.intent.dsl` names it as its first line and holds only its body:

```
component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
    implements(std.pager)
    state {
        has(page, Int, 1)
    }
    …
}
```

`lib/ui/paging.intent.dsl` holds another `Pager` that implements the same contract: it keeps the
position of the first row shown, not a page number, and lays out previous, the page info and next in
one row. Both pass the contract's examples, each on its own host. An app changes one line,
`import(std.list)` to `import(ui.paging)`, and nothing else: everything it says of its pager is in
the contract. Write a contract in a file of its own when a second library should be able to take a
component's place; otherwise the block is enough.

**What a module offers** is one command away, without opening its file: `intent show std.list`
prints each module of a library with its purpose and its contract (never its body), and
`intent show apps/15-tickets-ui.intent.dsl` an app's contract, what it uses and the data it starts
with.

**Looks** are words too. A bundle can carry a `design` (`lib/ui/admin.intent.dsl`):

```
design {
    look("A calm, modern SaaS admin. Light neutral page background; white surfaces with a thin neutral border and a subtle shadow; …")
    color(brand, indigo)
    color(neutral, slate)
    radius(large)
}
```

Elements take a presentation (`as = table`, `as = sidebar`, `as = secondary`) and an optional
`look("…")`. Styled builds are checked in a real browser for layout and consistency.

**Refined types** give a kind of text or number one precise rule (`lib/std/text.intent.dsl`):

```
refined(Email, Text, matching = "[^@\s]+@[^@\s]+\.[^@\s]+")
```

"is a valid Email" in any sentence then means exactly that rule, in every target.

## 5. Improving someone else's app

`extends` takes a whole published app and changes named parts of it. Nothing is copied.
`apps/14-supportdesk.intent.dsl` tunes the standard helpdesk:

```intent
app(SupportDesk) {
    purpose("Our support desk: the standard helpdesk, tuned to how we triage.")
    language(3)

    extends(support.helpdesk)

    override {
        text(pageTitle, is = "the text users see for @page: 'Queue', 'Reports' or 'Settings'", as = title)
    }

    override {
        has(sort, Sort, ByPriority)  // we triage by priority first
    }

    addTo(header, after = pageTitle) {
        text(slaNote, "Urgent tickets are answered within the hour.", as = caption) {
            visibleWhen("@page is @Inbox")
        }
    }

    dropExample("paging")  // pages follow priority order now

    example("triage by priority") {
        see(pageTitle, "Queue")
        see(ticketId, "#8", row = 1)
    }
}
```

The base's examples still run unless you drop them by name (`dropExample`). When the base changes, the
checker tells you which of your overrides touch the part that changed.

## 6. Projects and dependencies

A project lists where its bundles come from and which versions it needs
(`examples/consumer/intent.project`):

```
project consumer
registry ../../registry
requires {
  support.helpdesk 2.0
}
```

`intent install` downloads them and pins exact versions and hashes in `intent.lock` (in that
folder: `intent install desk.intent.dsl`, then `intent check desk.intent.dsl`).
`intent publish` computes a bundle's version from its names and types, a component's contract, a
contract's events, its `always` and change rules, *and* the behaviour of its demo app, so a change
that breaks users is a new major version. Every published version says the language it is written
in, and a requirement is only ever met by a version in the language the compiler reads.

---

## 7. An API instead of a screen

`profile(api)` describes an HTTP service. From `apps/api/tickets-api.intent.dsl`:

```
app(TicketsApi) {
    purpose("The support desk's tickets and comments, as an HTTP API.")
    language(3)

    import(support.tickets)

    implements(support.ticketsApi)

    state {
        stored(tickets, List(Ticket)) {
            columns(id, subject, customer, priority, status, assignee)
            row(1, "Cannot log in after reset", "Mara Jansen", Urgent, Open, "Sam")
            …
            row(8, "Refund for double charge", "Noah Peters", Urgent, Open, nothing)
        }
    }

    endpoint(createTicket) {
        if("@subject, trimmed, is blank") {
            answer("400 'Subject is required'")
        }
        if("@customer, trimmed, is blank") {
            answer("400 'Customer is required'")
        }
        step("add a @Ticket to the end of @tickets with @id = the highest @id in @tickets + 1, or 1 when there is none, @subject and @customer trimmed, the given @priority, @status @Open and @assignee = nothing")
        step("publish @ticketCreated with the new ticket")
        answer("201 with the new ticket")
    }

    endpoint(solveTicket) {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        if("that ticket is @Solved") {
            answer("409 'Already solved'")
        }
        step("set its @status to @Solved")
        step("publish @ticketSolved with the ticket")
        answer("200 with the ticket")
    }

    example("creating a ticket") {
        call(createTicket, subject = "  Printer on fire ", customer = "Ann", priority = Urgent)
        see(createTicket.status, 201)
        see(createTicket.body.id, 9)
        see(createTicket.body.subject, "Printer on fire")
        see(ticketCreated.body.id, 9)
        call(listTickets)
        see(listTickets.body, rows = 9)
    }
}
```

- Endpoint steps are sentences, like handlers, with the structure written as language:
  `if("<condition>") { … } else { … }` and `answer("400 '…'")`, which ends the endpoint. A refusal's
  body is always `{ "error": "…" }`, and the checker reports an endpoint that does not answer
  on every path.
- **"That ticket"** is the row the request names: the contract says `path(id, ref(Ticket))`, so
  `if("that ticket does not exist") { … }` asks for it, and after that check the steps may use it.
- **Nothing** is a value: a ticket nobody has taken has `assignee` nothing (`Maybe(Text)` in
  the record), and `the highest @id …, or 1 when there is none` says what happens when a lookup
  finds nothing. Using a value that may be nothing without saying so is an error.
- The harness routes requests and checks their input before your steps run, with fixed
  messages (`400 "priority must be one of Urgent, High, Normal, Low"`).
- Examples `call` endpoints and `see` the answer: `status`, `body.<path>`, and headers.
- The build is a Node server (`node server.mjs`).

## 8. Contracts: what goes over the wire

The endpoint above has no method or path: they come from a **contract**, a file that says what
the service accepts and answers, and nothing about how (`lib/support/ticketsApi.intent.dsl`):

```intent
contract(support.ticketsApi) {
    purpose("The support desk's tickets and comments over HTTP: what clients send, and what they get back.")
    language(3)

    import(support.tickets)

    event(ticketCreated, Ticket, "a ticket was created, by anyone")
    event(ticketSolved, Ticket, "a ticket was solved, by anyone")

    endpoint(createTicket, POST, "/tickets", "makes a ticket and announces it") {
        body(subject, Text)
        body(customer, Text)
        body(priority, Priority)
        answers(201, Ticket)
        answers(400, Problem)
    }

    endpoint(solveTicket, POST, "/tickets/{id}/solve", "marks a ticket as solved and announces it") {
        path(id, ref(Ticket))
        answers(200, Ticket)
        answers(404, Problem)
        answers(409, Problem)  // already solved
    }
}
```

Every endpoint and every event has a sentence, its last value: what it does, or what happened. The
contract is all that someone who calls the service gets to read.

A service that no other spec needs to name keeps its contract in its own file: a `contract { … }` block,
the app's first block after `purpose`, `language`, `profile` and the imports, with the same events and
endpoint signatures; the `endpoint(name) { … }` blocks after it hold the steps, exactly as above
(`apps/api/ledger-api.intent.dsl`):

```intent-excerpt
app(LedgerApi) {
    purpose("A ledger: only deposits and withdrawals change the balance.")
    language(3)
    profile(api)

    contract {
        endpoint(showBalance, GET, "/balance", "the money in the account now") {
            answers(200, Balance)
        }
    }

    endpoint(showBalance) {
        answer("200 with a @Balance with @amount = @balance")
    }
}
```

The contract is checked everywhere: the checker (every endpoint implemented, every status
declared), the compiler (only declared statuses compile), and every answer and every event in
every test. **Events** are part of it: `publish @ticketCreated with …` in a step sends one to
everyone listening.

## 9. Layers: the parts of a service nobody wants to rewrite

CORS, API keys and safe headers are the same for every API. They are **layers**: specs of
their own in `lib/std/http/`, built and verified once, reused by every API that runs `behind` them
(`apps/api/desk-api.intent.dsl`):

```
app(DeskApi) {
    purpose("The support desk's API for agents, called from the desk's web pages.")
    language(3)

    import(support.tickets)

    implements(support.deskApi)

    // The first layer sees every request first and every answer last.
    behind(secure, std.http.secure)
    behind(cors, std.http.cors) {
        set(origins, "https://desk.example")
        set(headers, "content-type", "x-api-key")
    }
    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-7f3a", "Ann")
            row("k-sam-91bc", "Sam")
            row("k-lin-44d0", "Lin")
            …
        }
    }

    choice(Role, Agent, Lead)

    record(Grant) {
        has(who, Text)  // a caller, as the key layer names them
        has(role, Role)
    }
    …
    access {
        roles(grants)
        rule("anyone, without a key, may call @health")
        rule("an @Agent may call @myTickets, @takeTicket and @addComment")
        rule("an @Agent may call @solveTicket when that ticket's @assignee is the @caller: 'Only the assignee can solve this ticket'")
        rule("a @Lead may call every endpoint")
        rule("an @Agent may hear @ticketAssigned and @ticketSolved when its body's @assignee is the @caller")
        rule("a @Lead may hear every event")
    }
    …
}
```

`std.http.apiKey` **provides** `caller` (the owner of the key) to every endpoint, so steps can
say "the caller". The **`access`** block says who may call which endpoint and hear which event.
Once an api has one, everything it does not permit is refused. The harness checks the rules before
an endpoint runs: a refusal is a 403 with the rule's message, and every decision is written to an
audit log. Who holds a role is data (`grants`), so a revoked role counts from the next request. An
api with a key layer and no `access` block is an error (`NO_ACCESS`): every key holder could call
every endpoint. Examples call as someone: `call(solveTicket, as("Ann"), id = 4)`.

A layer is a small spec too. The whole of `lib/std/http/secure.intent.dsl`:

```intent
layer(std.http.secure) {
    purpose("Safe headers for a JSON API: answers are not sniffed, framed, cached, or leak where a request came from.")
    language(3)

    afterEveryAnswer {
        step("set header x-content-type-options to 'nosniff'")
        step("set header x-frame-options to 'DENY'")
        step("set header referrer-policy to 'no-referrer'")
        step("set header cache-control to 'no-store'")
        step("set header content-security-policy to \"default-src 'none'; frame-ancestors 'none'\"")
        step("every other header, the status and the body stay as they are")
    }

    example("every answer gets the headers") {
        request(GET, "/tickets")
        see(status, 200)
        see(header.`x-content-type-options`, "nosniff")
    }
}
```

A part of a name that is not itself a name, such as a header with dashes, goes in backticks.

## 10. A screen that talks to an API

A screen `uses` a contract, calls its endpoints, and handles the answers and events
(`apps/15-tickets-ui.intent.dsl`):

```
app(TicketsUi) {
    purpose("A small front end for the tickets API: list, add and solve tickets.")
    language(3)

    import(support.tickets)

    uses(support.ticketsApi, as = tickets)

    examplesWith {
        wire(tickets, "apps/api/tickets-api.intent.dsl")
    }

    state {
        has(rows, List(Ticket), listOf())  // the tickets, newest first
        has(draft, Text, "")
        has(problem, Text, "")
    }
    …
    on(start) {
        step("call @tickets.listTickets")
    }

    on(answer, tickets.listTickets) {
        if("its status is 200") {
            step("set @rows to its body")
        }
    }

    on(click, add) {
        step("call @tickets.createTicket with @subject = @draft, @customer = 'Web' and @priority = @Normal")
    }

    on(answer, tickets.createTicket) {
        if("its status is 201") {
            step("clear @draft and @problem")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(event, tickets.ticketCreated) {
        if("no row in @rows has its body's @id") {
            step("add its body at the start of @rows")
        }
    }

    example("another agent adds a ticket") {
        call(tickets.createTicket, subject = "Coffee machine broken", customer = "Iris", priority = Low)
        see(rows, rows = 9)
        see(subject, "Coffee machine broken", row = 1)
    }
}
```

- **Import what you use.** `Ticket` and `@Solved` come from `support.tickets`, so the screen
  imports it itself, even though the contract imports it too: a reader can always see where a
  name comes from.
- **No mocks.** `examplesWith { wire(tickets, "…") }` names the real API spec that answers
  `tickets` in this screen's examples. They run against a build of it, with its seed data: that is
  why the list has 8 rows.
- Calls are answered right after the step that made them; the screen you `see` is settled.
- **Other clients.** In a screen's example, `call(tickets.createTicket, …)` is *someone else*
  calling the API. The screen only sees the event, so this example proves the list follows
  other people's changes.
- In the browser, calls go out with `fetch` and events arrive over Server-Sent Events.

## 11. Signing in: a key from the screen

A screen sends the user's key through a **client layer**, bound to its state
(`apps/16-desk-ui.intent.dsl`):

```
app(DeskUi) {
    purpose("An agent's own tickets, after signing in with their API key.")
    language(3)

    import(support.tickets)

    uses(support.deskApi, as = desk) {
        through(std.http.sendKey) {
            set(key, apiKey)
        }
    }

    examplesWith {
        wire(desk, "apps/api/desk-api.intent.dsl")
    }

    state {
        has(apiKey, Text, "")  // the key the agent signed in with
        has(mine, List(Ticket), listOf())
        has(problem, Text, "")
    }

    screen {
        field(apiKey, "API key")
        button(signIn, "Show my tickets") {
            enabledWhen("@apiKey is not blank")
        }
        …
    }

    on(answer, desk.myTickets) {
        if("its status is 200") {
            step("set @mine to its body and clear @problem")
        }
        elseIf("its status is 401") {
            step("clear @mine and set @problem to the error")
        }
        else {
            step("set @problem to 'Could not load your tickets'")
        }
    }

    example("a wrong key") {
        type("k-bob-0000", into = apiKey)
        click(signIn)
        see(problem, "Unknown API key")
    }

    example("before signing in, nothing arrives") {
        call(desk.takeTicket, as("Ann"), id = 4)
        see(mine, rows = 0)
        see(problem, hidden)
    }
}
```

Signing in is just setting `apiKey`: every call and the event stream carry it from then on.
The last example proves that a screen without a key gets no events, because the API's key
layer refuses its event stream, in tests as in the browser.

---

## 12. Time: days, moments and a clock you control

`Date` is a day and `DateTime` a moment, to the minute. Every sentence can read the clock as
`@today` and `@now`. In tests the clock is yours: every example starts at the same moment, and
`wait` moves it on. From `apps/17-habits.intent.dsl`:

```
    examplesStartAt("2026-09-24 08:00")

    record(Done) {
        has(habit, Int)  // the id of the habit
        has(day, Date)
    }
…
            button(done, "Done today") {
                enabledWhen("this habit has no @Done on @today")
            }
…
    example("the next day") {
        click(done, row = 1)
        wait(1d)
        see(date, "Friday 25 Sep 2026")
        see(done, enabled, row = 1)
        see(streak, "3 days", row = 1)
        click(done, row = 1)
        see(streak, "4 days", row = 1)
    }
```

A service can do work on a timer. From `apps/api/notices-api.intent.dsl`, where a notice disappears
when its time is up:

```
every(1m) {
    forEach(notice, in = notices, whose = "@expiresAt is at or before @now") {
        step("remove @notice from @notices")
        step("publish @noticeExpired with @notice")
    }
}

example("a notice lives for its minutes") {
    call(post, text = " Lunch at noon ", sender = "Ann", duration = 30)
    see(post.status, 201)
    see(post.body.expiresAt, date("2026-09-24 09:30"))
    wait(29m)
    call(list)
    see(list.body, rows = 1)
    wait(1m)
    see(noticeExpired.body.text, "Lunch at noon")
}
```

- A date or a moment is written `date("2026-09-24")`, `date("2026-09-24 09:30")`. They are text
  underneath (`"2026-09-24"`, `"2026-09-24T09:30"`), so they sort
  and compare as you expect, and are the same in TypeScript and JSON. Computing with them
  ("the day before", "30 minutes after", "the weekday of", "as a date") uses the standard helpers.
- In the browser and on the server the clock is the local time; recurring work runs on a timer.
- Random sessions let time pass too, so two builds that treat time differently are caught.

### What survives a restart

State is gone when the app starts again, unless a field is `stored` instead of `has`. A table of start values is `columns(…)` and a
`row(…)` per row. Mark what the user would
be upset to lose, not what belongs to one visit. From `apps/17-habits.intent.dsl`:

```
    state {
        stored(habits, List(Habit)) {
            columns(id, name)
            row(1, "Walk")
            row(2, "Read")
        }
        stored(dones, List(Done)) {
            columns(habit, day)
            row(1, date("2026-09-22"))
            row(1, date("2026-09-23"))
            row(2, date("2026-09-20"))
        }
        has(draft, Text, "")
    }
…
    example("kept after a restart") {
        type("Stretch", into = draft)
        click(add)
        click(done, row = 1)
        type("half a", into = draft)
        restart
        see(habits, rows = 3)
        see(name, "Stretch", row = 3)
        see(done, disabled, row = 1)
        see(draft, "")
    }
```

The harness keeps stored fields (in the browser, or in a data file for an API) and, in tests,
checks after every `restart` that they came back exactly as they were. An API does the same:
`apps/api/tickets-api.intent.dsl` keeps its tickets, and a new ticket after a restart still gets
the next id.

## 12b. Several screens

An app with pages gives each screen a name and an address. From `apps/19-ticket-pages.intent.dsl`:

```
screen(ticket, "/tickets/{id}") {
    path(id, Int)
    text(title, is = "\"#{@id} {the @subject of the ticket whose @id is @id, or \"No such ticket\" when there is none}\"")
    text(seen, "Ticket pages opened: {@visits}")
    button(solve, "Solve") {
        enabledWhen("there is a ticket whose @id is @id and that ticket is @Open")
    }
    button(back, "Back")
}

on(click, open) {
    step("go to @ticket with @id = the @id of that ticket")
}
…
example("a ticket by its address") {
    open("/tickets/3")
    see(title, "#3 Dark mode")
    see(solve, disabled)
    goBack
    see(screen, list)
}
```

The harness keeps where the app is: in the browser the address after `#`, with the back button;
in tests a history the driver keeps.

## 13. Examples: the steps you can use

```
type("Milk", into = draft)          choose(Open, in = filter)      toggle(done, row = 1)
click(add)                          click(remove, row = "Milk")
see(count, 2)                       see(add, disabled)             see(empty, hidden)
see(shown, rows = 1)                see(stock, atLeast(0))         see(qty, atLeast(1), every = cart)
wait(3s) / wait(1d) / tick(5)       snapshot("queue")              restart   (screens and apis)
steer(pay, loseAnswer) / steer(pay, loseRequest) / steer(pay, duplicate) / steer(pay, fail, 3)   (a screen's api)
open("/tickets/3")   goBack   see(screen, ticket)   see(path, "/tickets/3")   (several screens)
call(createTicket, a = 1)           see(createTicket.body.id, 9)   see(ticketCreated, absent)   (apis)
call(x, as("Ann"), id = 4)          call(x, header(`x-api-key`, "…"))   see(x.header.vary, "origin")
request(OPTIONS, "/tickets", header(origin, "…"))                  steerRandom(Die, 6, 6)   (draws)
```

Write examples you could compute by hand. They are the only thing that says what "right" is:
a literal compiler turns a vague spec into consistent, *unintended* behaviour.

## 14. Working with it

```sh
npm install
node compiler/cli.ts check apps/02-todo.intent.dsl     # the checker: names, types, bindings, examples
node compiler/cli.ts expand apps/14-supportdesk.intent.dsl   # the spec as the compiler reads it: imports resolved, components expanded
node compiler/cli.ts build apps/02-todo.intent.dsl     # twin build → runs/single/02-todo/ts/index.html
node compiler/cli.ts build apps/api/desk-api.intent.dsl  # → runs/single/desk-api/ts/server.mjs
node compiler/cli.ts schema --write                    # .dsl/intent.json: which keyword may stand where
```

- **The checker** runs in milliseconds and catches most mistakes with a file and line: an
  unknown name, a button without a handler, an element no example checks, a call to an
  endpoint the contract does not have.
- **The schema** `.dsl/intent.json` (`intent schema --write`) says which keyword may stand where.
  With the dsl-lang editor support it gives completion and checking while you type.
- **A build** compiles twice, runs every example and `always` rule, and compares the two apps
  on random sessions. The result is cached: building an unchanged spec again is instant.
- **When a build stops**, it says why in terms of your spec: an example that fails (with the
  screen at that moment), a rule a session broke (with the steps), or an ambiguity (the two
  readings, and the sentence or example that would settle it).
- **Open a UI build** by opening its `index.html`. A screen that uses an API sends its calls to
  the page's origin, or where a tag in the page says: `<meta name="intent-api"
  content="desk=http://localhost:3000">`.

## 15. Where to look next

| File | What it shows |
|---|---|
| `apps/01-counter.intent.dsl` | state, a screen, handlers, examples |
| `apps/02-todo.intent.dsl` | records, choices, `derive`, lists, templates, built-in behaviour |
| `apps/04-pomodoro.intent.dsl` | a clock (`clock(1s)`, `on(tick)`, `wait(3s)` in examples), and a private operation two handlers share (`operation(nextPhase)`, `call @nextPhase`) |
| `apps/07-shop.intent.dsl` | a cart, numeric `always` rules on every row |
| `apps/09-board.intent.dsl` | `always` rules |
| `apps/10-helpdesk.intent.dsl` | a large styled app: sections, a drawer, a table, a chart |
| `apps/12-helpdesk-bundled.intent.dsl` | the same app built from bundles |
| `apps/14-supportdesk.intent.dsl` | refinement: `extends`, `override`, `addTo`, `dropExample` |
| `apps/17-habits.intent.dsl` | dates, `@today`, and `wait` in examples |
| `apps/31-frozen-approvals.intent.dsl` | rules over changes |
| `apps/32-checklists.intent.dsl` | a list inside each row |
| `apps/34-ref-navigation.intent.dsl` | references to other records, followed with `'s` |
| `apps/36-table.intent.dsl` | random values: dice and a shuffled deck |
| `apps/api/notices-api.intent.dsl` | `@now` in an API, and recurring work (`every(1m)`) |
| `apps/api/tickets-api.intent.dsl` | an API implementing a contract, publishing events |
| `apps/api/desk-api.intent.dsl` | an API behind layers, with `access` rules per caller |
| `apps/15-tickets-ui.intent.dsl` | a screen calling an API, following events |
| `apps/16-desk-ui.intent.dsl` | signing in with a key through a client layer |
| `lib/` | bundles, contracts and layers to reuse |
| [`LANGUAGE.md`](LANGUAGE.md) | the full reference: how a spec is written, what it means, and every keyword in §10 (also the compiler's prompt) |
| [`TOOLS.md`](TOOLS.md) | the commands, locking, the registry and the checker's codes |
| [`STABILITY.md`](STABILITY.md) | what the language promises |
| [`CHANGELOG.md`](CHANGELOG.md) | how the language grew, and the next candidates |
| [`../skills/intent-spec/SKILL.md`](../skills/intent-spec/SKILL.md) | how an LLM should write specs with you |
