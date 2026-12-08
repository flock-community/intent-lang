# Design: language 3 on paper — a module is known by its contract

Status: draft for step 1 of `modules.md`. Nothing here is built. The chapter below is written the way
the reference would say it, so that a model that has never seen it can be asked to write specs from it.
What those models get wrong changes the chapter. The last sections say what changes for each construct
of language 2, what each round with fresh models changed, and what was decided after it.

<!-- chapter:start -->
## Modules and contracts

A **module** is a piece of a system with its own state: a component, a layer, a service, a job or a
screen app. Everything outside a module knows it only by its **contract**. Nothing outside can read or
change what the contract does not name.

### Ports

A contract is a list of **ports**. There are four kinds. Each port has a name, a type and a sentence that
says what it means, because the contract is all its user gets to read.

| Port | Direction | What it is | As in |
|---|---|---|---|
| `param` | in | a value the user gives the module, and may change at any time | `param(size, Int, "how many rows a page has", default = 5)` |
| `provides` | out | a value the user can read at any time | `provides(visible, List(T), "the items on the page that is shown")` |
| `operation` | in | something the user asks the module to do, at a moment | `operation(goTo, "shows that page") { param(page, Int) }` |
| `event` | out | something the module announces, at a moment, with what it carries | `event(pageChanged, Int, "the user went to another page")` |

- A `param` without `default` must be given.
- An `operation` may have params of its own in its block.
- A domain adds its own ports:
  - An HTTP contract writes an operation as an `endpoint` with a method, a path and the statuses it may
    answer.
  - A screen contract has a `screen` block that lists the elements a user can see and act on, and its
    slots.

### At once, or later

A contract says of every operation whether it is done at once or answers later. The user writes
different things for the two, so it has to be visible in the contract.

| In the operation's block | The operation | The user writes |
|---|---|---|
| nothing | is done at once, within the step that calls it, and gives nothing back | `step("call @pager.goTo with page = 1")` |
| `returns(Type)` | is done at once and gives a value | the value in a sentence: `"the @sha256 of the given @source"` |
| `answers(Type)`, once or more | answers later, with one of these | `step("call @docs.summarize with text = @draft")`, and a handler `on(answer, docs.summarize) { … }` |

```
operation(goTo, "shows that page") { param(page, Int) }
operation(sha256, "the hash, as 64 hex digits") { param(text, Text) returns(Text) }
operation(summarize, "a summary of the text, in a few sentences") {
    param(text, Text)
    answers(Summary)
    answers(Problem)
}
endpoint(createTicket, POST, "/tickets") {     // an HTTP endpoint always answers later
    body(subject, Text)
    answers(201, Ticket)
    answers(400, Problem)
}
```

- **At once** means: no waiting and no failure. The step after the call sees the result. Such an operation
  can only be offered by a module that is built into the user's own build: a component (`use`), a layer
  (`behind`, `through`) or a platform (`import`).
- **Later** means: the answer is an event of its own. Until it comes the user goes on, and it may come
  late, not at all, or as a failure. The user says what happens then in `on(answer, …)`.
- A contract that has an operation with `returns`, or one with neither `returns` nor `answers`, can't be
  named by `uses` or wired in a system: those reach a module that runs somewhere else.
- A component, a layer or a platform may also have operations that answer later.
- `answers(201, Ticket)`, with a status, is the HTTP form. In `on(answer, …)` the handler tells the
  answers apart ("its status is 201", or "its body is a @Problem"). Its `else` covers an answer that is
  none of the declared ones, or that never came.
- An event is always "at a moment": it arrives when the handler that published it is done.

### Writing a contract

A contract stands in the module it belongs to, as its first block:

```
component(Pager, of = T) {
    contract {
        param(items, List(T), "the list to show one page at a time")
        param(size, Int, "how many rows a page has", default = 5)
        provides(visible, List(T), "the items on the page that is shown")
        operation(goTo, "shows that page, or the last page when there are fewer") {
            param(page, Int)
        }
        event(pageChanged, Int, "the user went to another page with a button; it carries the page's number")
        screen {
            text(pageInfo)
            button(previous)
            button(next)
        }
        always {
            see(visible, rows = atMost(size))
        }
        example("never past the last page") {
            given(items, listOf(1, 2, 3))
            given(size, 2)
            see(pageChanged, absent)
            click(next)
            see(pageInfo, "Page 2 of 2")
            see(next, disabled)
            see(pageChanged, 2)
            call(goTo, page = 1)
            see(visible, listOf(1, 2))
            see(pageChanged, 2)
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
        step("publish @pageChanged with @current")
    }
    on(click, next) {
        step("set @page to @current + 1")
        step("publish @pageChanged with @current")
    }
}
```

What follows the `contract` block is the module's **body**. It is private.

- The body gives every `provides` port a state value or a derived value of the same name and type. Like
  any derived value, it follows the params and the state at every moment.
- The body says what each operation does, in a block with the operation's name: `operation(goTo) { … }`.
  The block takes the same statements as a handler (`step`, `if`, `else`, `forEach`). Its steps read the
  operation's params as "the given @page".
- The body announces an event with the step `publish @event with <value>`. An event is announced only
  where a step says so. Nothing is announced by itself: not when a param changes, and not when an
  operation runs. In the example above `goTo` publishes nothing, so the last `pageChanged` is still 2.
- After a `publish` step only `publish` steps may follow in that handler or operation. So an event
  carries the values as the handler left them, and the user's handler for it runs next.
- A step reads every value as the steps before it left it: after `set @page to @current + 1`,
  `@current` is the new page.
- The body's `screen` has every element the contract's `screen` lists, of the same kind. It may have more.
  Those are private: nothing outside can click or see them.
- State, derived values and handlers that the contract does not name are private.
- The body may have operations that the contract does not name. They are private too: only the module's
  own handlers and operations call them, with `step("call @nextPhase")`. What several handlers share is
  written this way, once:

  ```
  operation(nextPhase) {
      if("@phase is @Work") {
          step("increase @completed by 1")
          step("set @phase to @LongBreak when @completed is a multiple of 4, otherwise to @ShortBreak")
      }
      else {
          step("set @phase to @Work")
      }
  }
  on(click, skip) {
      step("call @nextPhase")
  }
  ```

  An app that writes no `contract` block may have them as well.
- A `contract` block has no `purpose` or `language` line of its own. It takes them from its file.
- A type parameter (`of = T`) is given by what the user sets: `set(items, sorted)`, with `sorted` a
  `List(Ticket)`, makes `T` `Ticket`.

A contract can also stand on its own, in a library, so that several modules can implement it:

```
contract(ui.pager, of = T) {
    purpose("Showing a long list one page at a time.")
    language(3)
    param(items, List(T), "the list to show one page at a time")
    …
}
```

```
component(Pager, of = T) {
    implements(ui.pager)
    state { … }
    …
}
```

A module has exactly one contract: its own `contract` block, or one `implements` line. The contract's
`always` rules and examples are tests that every implementation has to pass.

A screen app or a job that nothing calls, and that needs nothing given to it, writes no `contract` block.
Its contract is the one its domain gives: a screen app shows the elements of its screen, and a job shows
its state. It writes a `contract` block when whatever runs it has to give it something:

```
app(UrgentWatch) {
    purpose("Passes every urgent alert on to the people on call.")
    language(3)
    profile(job)
    contract {
        param(alertsKey, Text, "the key this job calls the alerts service with")
    }
    uses(notify.alertsApi, as = alerts) {
        through(std.http.sendKey) {
            set(key, alertsKey)
        }
    }
    …
}
```

A module's params are given by whatever runs it, always with `set(param, value)`: in the block of `use`
for a component, of `behind` or `through` for a layer, of `runs` for a module of a system, and in
`examplesWith` for the module's own examples. The value is a literal, or the name of a state value, a
derived value or a param of the module that gives it. A job with a `contract` block still shows its
state to examples.

A key is a value like any other. A screen gets it from the person who signs in, as state. A job or a
service that calls a guarded service gets it as a param. The keys a spec writes are sample keys for
examples. The real ones are the deployment's, like addresses.

A contract declares the types its ports need with `record` and `choice`, or imports them. `Problem` is
built in. A contract on its own has a `purpose` and a `language` line, like every file. A `contract` block
inside a module has neither: the module's file has them. An `endpoint` and an `event` need their sentence
like any port.

A **platform** is a contract that the installation implements in reviewed code, so it has no body. Its
block is the contract, and a spec gets it with `import`:

```
platform(std.crypto) {
    purpose("Hashes that need exact, reviewed code.")
    language(3)

    operation(sha256, "the hash of the text, as 64 lower-case hex digits") {
        param(text, Text)
        returns(Text)
    }

    example("the standard's test vector") {
        call(sha256, text = "abc")
        see(sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }
}
```

A `component` that is only a look (`component(StatCard, "A small label above a large number.", as = card)`)
has no state and no behaviour. It is not a module and has no contract.

### Using a module

What the user of a module can write, and nothing else:

| The user wants to | Writes | Where |
|---|---|---|
| give a param | `set(items, sorted)` | in the block of `use`, `behind` or `through` |
| read a provided value | `@pager.visible` | in any sentence |
| ask for an operation | `step("call @pager.goTo with page = 1")` | in a handler |
| use what an operation returns at once | `"the @sha256 of the given @source"` | in any sentence |
| react to an event | `on(event, pager.pageChanged) { … }`, where "its body" is what the event carries | as a handler |
| react to the answer of an operation that answers later | `on(answer, tickets.createTicket) { … }` | as a handler |
| fill a slot | `fill(body) { … }` | in the block of `use` |
| drive it in an example | `click(pager.next)`, `see(pager.pageInfo, "Page 2 of 2")`, `see(pager.visible, rows = 2)` | in an example |

```
app(Helpdesk) {
    purpose("A support desk.")
    language(3)
    import(std.list.Pager)

    screen {
        field(search, "Search")
        list(shown, of = Ticket, is = "@pager.visible") {
            text(subject)
        }
        use(pager, Pager) {
            set(items, sorted)
        }
    }

    on(type, search) {
        step("call @pager.goTo with page = 1")
    }
    on(event, pager.pageChanged) {
        step("set @lastPage to its body")
    }
}
```

`@pager.page` is an error here: `page` is not in the contract of `Pager`. So is a handler for one of the
module's elements (`on(click, pager.next)`), and so is `visibleWhen` or `enabledWhen` on one. The elements
a contract lists are there for examples to drive and check, never for the user's own behaviour. To react
to what happens inside a module, the user handles its events. The table is the same for a module named by
`use` and for one named by `uses`.

There are three ways to name the module you use:

- `use(name, Component)` places a component on the screen. The component comes from an `import`. To use
  another implementation of the same contract, change the import.
- `uses(area.contract, as = name)` says the module calls whatever implements that contract. Which module
  that is, is said by a system (below). For the module's own examples it is said by `examplesWith`.
- `behind(name, area.layer)` and `through(area.layer)` put a layer around a service or around a client.

### What a module's examples run with

A module's examples need the things around it. One block says what they are:

```
app(TicketsUi) {
    purpose("A small front end for the tickets API.")
    language(3)
    uses(support.ticketsApi, as = tickets)

    examplesWith {
        wire(tickets, "services/tickets-api.intent.dsl")
    }
    …
    example("another agent adds a ticket") {
        call(tickets.createTicket, subject = "Coffee machine broken", customer = "Iris", priority = Low)
        see(rows, rows = 9)
    }
}
```

- `wire(alias, "file")` names the module that answers a `uses` in this module's examples. It is a real
  module that implements the contract, built and verified on its own. It is never a mock. It starts fresh
  for every example, so the examples can count on its starting data, and it shares the example's clock
  and chance.
- A call is answered right after the step that made it, before the next `see`. The events it caused
  arrive right after its answer.
- `set(param, value)` gives a param of this module, and `has(…)` gives sample state of this module.
  `wire`, `set` and `has` lines stand together in the one block.
- An example sees what the module's domain shows, and nothing else. In a screen app that is the elements
  of the screen: `see(changes, 3)` needs an element `changes`, and state that is on no element can't be
  seen. In a job it is the job's state. In a service it is its answers, its events and its audit. What
  has to hold for state that nothing shows is said by an `always` rule.
- The starting data of a wired module is in the `state` block of the file that `wire` names. An example
  that counts on it ("9 rows") depends on that file: when its starting data changes, the examples of
  every module that wires it run again.
- A `call(alias.operation, …)` in an example is another user of that module: this module does not get
  the answer, only the events that follow.

### Examples of a contract

An example in a contract uses only the contract's ports and the elements of its `screen`:

| Step | Means |
|---|---|
| `given(items, listOf(1, 2, 3))` | the param has this value from here on |
| `call(goTo, page = 2)` | the user asks for the operation |
| `call(sha256, text = "abc")`, then `see(sha256, "ba78…")` | what an operation returned at once |
| `call(createTicket, subject = "Printer")`, then `see(createTicket.status, 201)`, `see(createTicket.body.subject, "Printer")` | the answer of an operation that answers later, once it has come |
| `see(visible, rows = 2)`, `see(visible, listOf(3))` | the provided value, checked like any value |
| `see(pageChanged, 2)`, `see(pageChanged, absent)` | the last event of that name, however many there were, carried this; or none was announced since the example began |
| `see(ticketCreated.body.subject, "Printer")` | a field of what the last event carried, when that is a record. `see(pageChanged, 2)` is short for `see(pageChanged.body, 2)` |
| `click(next)`, `see(pageInfo, "Page 2 of 2")`, `see(next, disabled)` | the listed elements, as in any example |

The contract's `screen` gives an element only its name and kind. What the element shows is fixed by the
contract's examples: every implementation has to show "Page 2 of 2" there. As in any example, a click
on a disabled button is an error.

### Systems

A **system** says which modules run together and which module answers each `uses`:

```
system(Desk) {
    purpose("The support desk: its API, the agents' inbox and the job that watches urgent tickets.")
    language(3)

    runs(api, "services/tickets-api.intent.dsl")
    runs(inbox, "apps/tickets-ui.intent.dsl") {
        wire(tickets, api)
    }
    runs(watch, "apps/urgent-watch.intent.dsl") {
        wire(alerts, api)
    }

    example("a ticket made in the inbox reaches the watch job") {
        at(inbox) {
            type("Printer on fire", into = draft)
            click(add)
        }
        at(api) {
            see(ticketCreated.body.subject, "Printer on fire")
        }
        at(watch) {
            see(passedOn, 1)
        }
    }
}
```

- `runs(name, "file")` is one module of the system, by the name the system gives it. The file may be
  another system.
- `wire(alias, name)` in its block says which module answers the `uses` that the module calls `alias`.
  That module must implement the contract the `uses` names. Every `uses` of every module is wired.
- `set(param, value)` in its block gives a param of that module: `runs(watch, "…") { wire(alerts, api)
  set(alertsKey, "k-watch-01") }`. Every param without a default is set.
- The alias is the module's own name for what it uses, and the second name is the system's. They may be
  the same word: `wire(api, api)`.
- An example of a system has `at(name) { … }` blocks. The steps in a block are steps of that module's own
  examples, and they may check whatever those may check. Blocks run in the order they are written. Before
  a block runs, every call, answer and event that the blocks before it caused has arrived, and whatever
  those caused in turn, until nothing is pending.
- At a service, `see` reads its last events whoever's call caused them. An answer is seen only for a
  call the block itself made: `at(api) { call(listTickets) see(listTickets.body, rows = 9) }`.
- In a system a module's own `examplesWith` wiring is not used: the system's wiring is.
- The names a system gives (its modules, and its own `uses`) are the system's. They don't clash with
  names inside a module: a system may call a need `pay` while a screen in it has a button `pay`.
- A name a system gives follows the rule for every name: it may be any word except the few the language
  keeps for itself (`nothing`, `true`, `false`, `random`, the type words, and `key`, which only a param
  may be called). A keyword is not one
  of them, because a name never stands where a keyword does: `runs(screen, "…")` and `at(screen) { … }`
  are fine.
- Every module's own `always` rules are checked after every step of a system's example too. A system has
  no `always` rules of its own: what has to hold across modules is shown by an example.

**A system is a module.** It can offer contracts to the outside and need contracts from the outside, so
a system can be one of the modules of a larger system:

```
system(Shop) {
    purpose("The shop: its orders service and the checkout screen. Payments are someone else's.")
    language(3)

    implements(shop.ordersApi, by = orders)
    uses(pay.paymentsApi, as = pay)

    runs(orders, "services/orders-api.intent.dsl") {
        wire(payments, pay)
    }
    runs(checkout, "apps/checkout.intent.dsl") {
        wire(orders, orders)
    }

    examplesWith {
        wire(pay, "services/test-payments.intent.dsl")
    }
}
```

- `implements(contract, by = name)` says the system offers that contract, and which of its modules
  answers it.
- `uses(contract, as = name)` in a system is something the system needs from outside. A module's `uses`
  can be wired to it. The system that this one runs in wires it, and `examplesWith` wires it for this
  system's own examples.
- A `uses` of a system that nothing wires is not an error in the system's file. It is one in a larger
  system that runs this one without wiring it. A contract that a system offers and nobody uses is fine.
- `at(name)` names a module of this system. When that module is itself a system, the block can do only
  what a user of its contracts can do. What happens inside it is for its own examples.
- A system may have `param` lines, each with its type and sentence, and pass them on:
  `runs(watch, "…") { set(alertsKey, watchKey) }`. The system that runs this one sets them, and
  `examplesWith` sets them for this system's own examples.
- A system has no state and no behaviour of its own.
- Where each module runs, and at which address, is not in a spec. That is the deployment's.
<!-- chapter:end -->

## What changes for each construct of language 2

| Language 2 | Language 3 |
|---|---|
| `component(Pager) { param(…) state … }`, and the app reads and sets its state (`set @pager.page to 1`, `set @toast.message to '…'`) | A `contract` block comes first. Params move into it. The app calls an operation (`call @pager.goTo with page = 1`, `call @toast.show with message = '…'`) and reads only what is provided. |
| `param(size, default = 5, doc = "Rows per page")`, with or without a type | `param(size, Int, "how many rows a page has", default = 5)`: the type and the sentence are required. |
| A param's value is pasted into the component's sentences when the component is copied into the app | A param is a value at run time. |
| A component's examples (`examplesWith { set(…) }`, `example(…)`) inside the component | They move into the contract. `given` sets a param, and `examplesWith` stays for sample records. |
| `layer(std.http.apiKey) { param(…) provides(caller, Text) beforeEveryRequest { … } }` | The same, with `param` and `provides` inside a `contract` block, each with its sentence. |
| `platform(std.crypto) { function(sha256, Text, text = Text) example(…) }` | A platform is a contract that the installation implements. Its block is the contract: `operation(sha256, "…") { param(text, Text) returns(Text) }`. |
| `contract(support.ticketsApi) { endpoint(…) event(…) }` and `implements(support.ticketsApi)` | Unchanged. Every `endpoint` and `event` gets a sentence. |
| An API app that declares its endpoints itself, with method and path | The signatures move into a `contract` block. The body keeps `endpoint(name) { … }` with the steps. |
| `uses(support.ticketsApi, as = tickets) { testedWith("…") }` | `uses(support.ticketsApi, as = tickets)`, and `examplesWith { wire(tickets, "…") }` for the app's own examples. A `system` wires it for everything else. |
| `function(sha256, Text, text = Text)`, and endpoints with `answers` | Every operation says whether it is done at once (`returns`, or nothing) or answers later (`answers`). |
| `on(event, alerts.alertRaised)`, `on(answer, tickets.createTicket)`, `call @tickets.createTicket with …` | Unchanged. A component's events and operations are used the same way. |
| The registry counts every state value, derived value and element of a component as its public surface | It counts the contract: the ports, the listed elements, the rules and the examples. |
| A screen app or a job | Unchanged, with no `contract` block, unless it takes a param (a key for a guarded service). A system sets it. |
| An example that sees state | Unchanged: an example sees what the domain shows (a screen's elements, a job's state, a service's answers, events and audit). |
| `rules { rule("Moving to the next @phase: …") }`, a rule that handlers refer to in prose | A private operation that the handlers call. The spike of step 2 found such a rule written out again in every handler that uses it. A rule that only says what a word means stays a `rule`. |
| `language(2)` | `language(3)`. Language 2 is no longer read, and nothing converts a spec: the checker shows the new form for each old one. |

## Round 1 with fresh models

Three models that had never seen the chapter (`claude-opus-5-5`, `claude-sonnet-5-5`, `claude-haiku-5-5`,
through `claude -p`, no tools) got a short primer of the base language, the chapter, and five tasks:
write a component with a contract, an app that uses it, a system of three modules, judge six lines as
allowed or not, and list what was unclear.

- **The words held.** All three wrote the contract block, `provides`, `operation`, `event`, a private
  body, `call @qty.reset`, `on(event, qty.changed)`, and a system with `runs`, `wire` and `at`, correctly
  at the first try. All 18 allowed-or-not answers were as intended.
- **Eleven things were unclear, and the chapter now says them:** which value `publish` carries after a
  `set`; that an operation does not announce an event by itself; what happens to a provided value and to
  events when a param changes; that a user can't handle or restrict a module's element; that a contract's
  examples fix what a listed element shows; that the last of several events is the one seen; that a
  `contract` block takes `purpose` and `language` from its file; whether `wire(api, api)` is allowed;
  when an `at` block runs; how `T` is given; and what an operation's block may hold.
- **One mistake was the chapter's own:** its example clicked a button that was already disabled.
- **Not about this chapter:** the primer did not show a `bundle`, so one model left it out, and none was
  sure how an example sees a state value.

The words `operation`, `provides`, `given`, `at`, `wire` and `runs` stay as they are.


## Decided after round 1

Three points were open after round 1.

1. **A contract shows whether an operation is done at once or answers later.** `returns` or nothing means
   at once, and `answers` means later. It also decides how a contract can be reached: only a contract
   whose operations all answer later can be named by `uses` and wired in a system.
2. **What a system says** was decided from what the specs of this repository need. Three pairs of apps
   already share one service (two apps on the payments API, a screen and a job on the notices API, two
   apps on the alerts API), and nothing runs them together. No service calls another yet. So a system
   says four things: which modules run, which module answers each `uses`, what the system itself offers
   and needs, and examples across modules. Because it can offer and need contracts, a system is a module,
   and systems nest. That is all an architecture needs to be checked. Where things run stays out of the
   spec, as the reference already says for services.
3. **`testedWith` is replaced by `wire` in `examplesWith`.** It named the service a screen's examples run
   against. The idea stays, because the reference chose it on purpose: "tests run against the real
   provider, not mocks". Only the place and the word change. `examplesWith` already says what a
   component's examples run with, and `wire` is the word a system uses for the same thing. So there is one
   place for "what my examples run with" and one word for "this answers that".

## Round 2 with fresh models

The same three models, fresh again, got the chapter with the three decisions in it. They wrote a
contract with an operation that answers later, a platform, the start of a screen in language 3, a system
that needs payments from outside and offers its orders API, and a larger system that runs it. They judged
seven lines as allowed or not.

- **All three wrote the same systems.** `Shop` came out the same in all three answers, down to
  `implements(shop.ordersApi, by = orders)`, `wire(payments, pay)` and `examplesWith`. `Mall` wired the
  shop's need to the real payments service in all three.
- **All 21 allowed-or-not answers were as intended,** among them: a contract with `returns` can't be
  named by `uses`, an operation that answers later gives no value to a sentence, and an example can't
  see a wired service's private state.
- **What was unclear, and is now said:** how a platform is written; where a contract's types come from;
  how an example checks a returned value or a later answer; when answers arrive in a module's own
  examples; how a handler tells several answers apart; that a built-in module may answer later; that a
  system's names don't clash with names inside its modules; what an `at` block can do with a nested
  system; and that an unwired need of a system is no error in its own file.
- **Not about this chapter:** an example that relies on a service's starting data has to know that data.
  All three models said so. It is how `testedWith` works today, and a system's examples have the same
  need. The reference has to say where a reader finds it.

## Decided after round 2

Six points were still open. They are decided from what the specs of this repository do today.

1. **A system has no `always` rules.** A rule across modules has to read a service's data, and that is
   behind its contract: a service shows answers and events, never its state. So a system checks every
   module's own rules in its examples, and shows what holds across modules with an example. A rule
   becomes possible when a service's contract can provide a value (see below).
2. **A key is a param.** Every screen in `apps/` that sends a key takes it from the person who signs in,
   and no job or service sends one yet. A module with no person gets its key as a `param` of its own
   contract, set by the system that runs it. That needs no new word, and it is why a screen app or a job
   may have a `contract` block.
3. **A module's examples always run with a real provider.** Answers drawn from the contract alone are not
   in the language.
4. **A system's module may be named like a keyword.** The rule for names is the one every name has.
5. **An example sees what the domain shows.** This is what the compiler does today: `see(changes, 3)`
   on a state value of a screen app is `UNKNOWN_NAME: no element`. The chapter now says it in one place.
6. **The starting data of a wired module is read in its file,** and `intent show <file>` prints it with
   the contract. The examples that count on it depend on that file.

A screen app or a job that nothing calls and that takes no param writes no `contract` block. Without
this, "every module has a contract" would put an empty block in every app.

## Later, with a need

These are not open. They wait for a spec that needs them.

- **A value that a service provides.** A `provides` port on a contract that is reached with `uses`: a
  value its users can always read, kept up to date by the plugin. With it a system could have `always`
  rules ("every order the checkout shows is one the orders service has").
- **A stand-in for a provider.** Random sessions of a module against every answer its `uses` contract
  allows, to test it against providers that don't exist yet.

## Round 3 with fresh models

The same three models, fresh again, got the chapter with the six decisions in it. They wrote a job that
calls a guarded service with no person to sign in, and a system that runs it beside a screen and the
service. They judged eight lines as allowed or not.

- **All three wrote the same thing:** a `contract` block with one `param` for the key, `through` that
  passes it on, `examplesWith` with `wire` and `set` together, and `set(stockKey, "k-watch-01")` in the
  system's `runs` block. The screen got no `set`, because its key is the person's.
- **All 24 allowed-or-not answers were as intended,** among them: state that no element shows can't be
  seen, a system has no `always`, a module may be called `screen` but not `key`, an app may have no
  `contract` block, and a param without a default must be set by the system.
- **What was unclear, and is now said:** that `key` is kept for params (the chapter used it as one
  while calling it reserved); what the value of `set` may be; that a job with a `contract` block still
  shows its state; that `wire`, `set` and `has` stand in one block; the two forms of seeing an event;
  that a system can have params and pass them on; that "arrived" covers a chain across modules; and
  whose answers a block at a service sees.
- **Not about this chapter:** how a module that only listens gets a guarded service's events, and what
  a contract says about being guarded. Both are the base language's (events per listener, `access`),
  and the new reference keeps them.
- **One answer went wrong outside the language:** Haiku's first answer was complete, and then filled up
  with tool calls that it made up. Its specs and answers were read from the part before that.
