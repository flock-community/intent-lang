# Design: language 3 on paper — a module is known by its contract

Status: draft for step 1 of `modules.md`. Nothing here is built. The chapter below is written the way
the reference would say it, so that a model that has never seen it can be asked to write specs from it.
What those models get wrong changes the chapter. The last sections say what changes for each construct
of language 2, and what is still open.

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
- An `operation` may have params of its own in its block, and `returns(Type)` when it gives a value back.
- A domain adds its own ports:
  - An HTTP contract writes an operation as an `endpoint` with a method, a path and the statuses it may
    answer.
  - A screen contract has a `screen` block that lists the elements a user can see and act on, and its
    slots.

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
- A step reads every value as the steps before it left it: after `set @page to @current + 1`,
  `@current` is the new page.
- The body's `screen` has every element the contract's `screen` lists, of the same kind. It may have more.
  Those are private: nothing outside can click or see them.
- State, derived values and handlers that the contract does not name are private.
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

A `component` that is only a look (`component(StatCard, "A small label above a large number.", as = card)`)
has no state and no behaviour. It is not a module and has no contract.

### Using a module

What the user of a module can write, and nothing else:

| The user wants to | Writes | Where |
|---|---|---|
| give a param | `set(items, sorted)` | in the block of `use`, `behind` or `through` |
| read a provided value | `@pager.visible` | in any sentence |
| ask for an operation | `step("call @pager.goTo with page = 1")` | in a handler |
| react to an event | `on(event, pager.pageChanged) { … }`, where "its body" is what the event carries | as a handler |
| react to an operation's answer, when the module is reached over a network | `on(answer, tickets.createTicket) { … }` | as a handler |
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
- `uses(area.contract, as = name)` says the app calls whatever implements that contract. Which module that
  is, is said by a system (below), or by `testedWith("file")` in its block for the app's own examples.
- `behind(name, area.layer)` and `through(area.layer)` put a layer around a service or around a client.

### Examples of a contract

An example in a contract uses only the contract's ports and the elements of its `screen`:

| Step | Means |
|---|---|
| `given(items, listOf(1, 2, 3))` | the param has this value from here on |
| `call(goTo, page = 2)` | the user asks for the operation |
| `see(visible, rows = 2)`, `see(visible, listOf(3))` | the provided value, checked like any value |
| `see(pageChanged, 2)`, `see(pageChanged, absent)` | the last event of that name, however many there were, carried this; or none was announced since the example began |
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

- `runs(name, "file")` is one module of the system, by the name the system gives it.
- `wire(alias, name)` in its block says which module answers the `uses` that the module calls `alias`.
  That module must implement the contract the `uses` names. Every `uses` of every module is wired.
- The alias is the module's own name for what it uses, and the second name is the system's. They may be
  the same word: `wire(api, api)`.
- An example of a system has `at(name) { … }` blocks. The steps in a block are steps of that module's own
  examples, and they may check whatever those may check. Blocks run in the order they are written. Before
  a block runs, every call, answer and event that the blocks before it caused has arrived.
- A system has no state and no behaviour of its own.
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
| `uses(support.ticketsApi, as = tickets) { testedWith("…") }` | Unchanged for the app's own examples. A `system` wires it for everything else. |
| `on(event, alerts.alertRaised)`, `on(answer, tickets.createTicket)`, `call @tickets.createTicket with …` | Unchanged. A component's events and operations are used the same way. |
| The registry counts every state value, derived value and element of a component as its public surface | It counts the contract: the ports, the listed elements, the rules and the examples. |
| `language(2)` | `language(3)`. Language 2 is no longer read. `intent seal` converts a spec. |

## Open points

- **Sync and async.** A component's operation is done within the step that calls it. An operation that is
  reached over a network answers later (`on(answer, …)`). The chapter says "when the module is reached
  over a network". Whether a spec should be able to tell from the contract alone is open.
- **`returns` for a component's operation.** A platform's operation gives a value that a sentence reads
  ("the @sha256 of the given @source"). Whether a component's operation may also give one is open. The
  chapter allows it and does not show it.
- **What a system says beyond wiring.** Where each module runs, how a call travels between two modules,
  and rules that hold across modules (`always` in a system) are not in the chapter yet.
- **`testedWith`.** It is a system of two, written inside the app. It could go once systems exist, at the
  cost of a system file for every screen that calls an API.
- **A module named like a keyword.** One model named a system's module `screen`. Whether a name a system
  gives may be a keyword is open.
- **What an app's example may see of its own state.** The models were unsure whether `see(changes, 3)`
  works in a screen app or needs an element. That is the base language, not this chapter, but the new
  reference has to say it once, in one place.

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
