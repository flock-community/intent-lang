# Intent — language reference (3)

Intent describes **what an interactive app must be**: its data, what is on screen, what
happens when the user acts, and examples that prove it. A compiler (an LLM held in place
by a harness) turns it into an app. The spec is the source; code is a disposable
derivative that must be rebuildable at any moment and behave the same every time.


## 1. Principles

1. **What, never how.** No functions, loops or code. Behaviour is short sentences; exactness
   comes from declared names, templates and examples.
2. **The screen is the contract.** Everything observable is a named element on `screen`.
   Two builds are "the same app" when every sequence of user actions produces the same
   screens.
3. **Examples are proof.** Behaviour that matters has an `example`. Every build must pass
   every example before it is accepted.
4. **Closed vocabulary.** Element kinds, event verbs and example steps are fixed. Unknown
   words are errors, never guesses.
5. **Silence has a default.** Where a spec says nothing, §9 decides — not the compiler.

## 2. Files and lexical rules

A spec is a file `<name>.intent.dsl` (UTF‑8) that holds **one statement**: `app(Name) { … }`, or
`bundle`, `contract`, `layer` or `platform`, with everything else in its block. It is written in
dsl-lang (the syntax of Kotlin calls, nothing more), and there is one syntax rule: **every statement
is a keyword called with values, and a block if it has parts**.

```intent
app(Counter) {
    purpose("Count clicks.")
    language(3)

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

Seven rules hold for every keyword:

1. **A statement is `keyword(values) { block }`.** The parentheses go when there is nothing in them
   (`state { … }`, `goBack`), the block when it has no parts. One statement per line; inside a
   block, indent 4 spaces per level.
2. **A spec is one statement**: `app`, `bundle`, `contract`, `layer` or `platform`. `purpose("…")`,
   what the spec is for, comes first in its block, then `language(3)`; the rest follows in any order.
3. **What you name is a bare name**: an element, a record, a field, a type, a choice's value
   (`add`, `Ticket`, `std.list.Pager`, `pager.next`). A part that is not a name goes in backticks:
   `` header.`x-api-key` ``, `` listTickets.`body[1]`.id ``.
4. **What you say is a string**: a label, a purpose, a path, a template, and every sentence (in
   `step`, `if`, `visibleWhen`, `let`, `rule`, …). Inside a sentence, a text stands between single
   quotes: `step("set @toast to 'Reply sent'")`. An apostrophe inside a word (`that ticket's @id`)
   is not a quote.
5. **The first values say what and which; an option has a name**: `type("Milk", into = draft)`,
   `see(title, "Milk", row = 1)`, `list(shown, of = Item)`, `section(sidebar, as = sidebar)`,
   `text(total, is = "the sum of @amount over @lines")`.
6. **Types and values are written as calls**, never with their own punctuation:

   | | Written |
   |---|---|
   | a list | `List(Ticket)` |
   | a value or nothing | `Maybe(Date)` |
   | a map by text keys | `Map(Text)` |
   | a reference | `ref(Person)`, `ref(Person, in = people)` |
   | an empty list, a list | `listOf()`, `listOf("a", "b")` |
   | a record | `recordOf(name = "Ann", age = 41)`, `recordOf()` |
   | a date, a date and time, an instant | `date("2026-03-01")`, `date("2026-03-01 09:00")`, `date("2026-03-01T08:00:00Z")` |
   | below zero | `minus(5)` |
   | nothing | `nothing` |
   | a duration | `250ms`, `1s`, `30m`, `2h`, `1d` |
   | a number compared (in `see`) | `atLeast(0)`, `atMost(5)`, `above(0)`, `below(9)` |

7. **Rows are statements too.** A table of start values is `columns(…)` and a `row(…)` per row:

   ```intent-excerpt
   state {
       has(tickets, List(Ticket)) {
           columns(id, subject, status)
           row(1, "Cannot log in", Open)
           row(2, "Invoice missing", Solved)
       }
   }
   ```

The rest of this section is what stands inside those statements.

- **References:** in a sentence (a step, a condition, a derived value, a rule, an endpoint's or
  a layer's steps), a name from the spec is written with `@`: `@draft`, `@Item`, `@Open`,
  `@pager.visible`, `@tickets.createTicket`. Everything else in the sentence is prose.

  ```intent-excerpt
  on(click, add) {
      if("no item in @items has the same @title as @draft") {
          step("add an @Item with @title = @draft trimmed to the end of @items")
      }
  }
  ```

  Declarations and fixed places need no `@`: `button(add, "Add")`, `on(click, add)`, `click(add)`,
  `see(count, 2)`, bindings (`set(items, sorted)`), options (`into = draft`). In a template string, a
  hole holds a lone name (`"Page {page} of {pageCount}"`) or a phrase with references
  (`"{number of @items not @done} left"`).
  The checker reports an `@name` that is not declared, and hints (`UNMARKED`) when a sentence
  uses a declared name without `@`: mark it if you mean it, or reword if you mean the English word.

  **References fit where they are used.** The English between references is free, but the
  phrases the language knows relate two references, and the checker holds each pair to its types
  (`TYPE`, or `UNKNOWN_NAME` for a missing field):

  | Phrase | Must hold |
  |---|---|
  | `set @x to @y` / `set @x to @Value` | `@y` is a value `@x` can hold (an Int fits a Decimal, a T fits a `Maybe(T)`) |
  | `increase` / `decrease @x by …` | `@x` is a number |
  | `@x is @Value`, `whose @field is @Value` | the value belongs to `@x`'s choice |
  | `@a's @b`, `the @b of the ticket`, `its body's @b` | `b` is a field of that record (of the answer's or event's body; of the row a `ref` points at) |
  | `add @y to (the end of) @xs` | `@y` fits the items of `@xs` |
  | `add a @Ticket … with @f = @y, @g @Value, the given @h` | each is a field of Ticket, and each value fits it; the list holds Tickets |
  | `call @api.endpoint with @p = @y` | `p` is a param of the endpoint, and `@y` fits it |
  | `@x is @y` / `@x is above @y` (below, at least, at most, after, before, …) | comparable types; an order needs numbers or moments |
  | `the ticket whose @f is @y` / `the @tickets whose …` | `f` is a field of Ticket, and `@y` fits it |

  **Relations are checked as relations.** A `ref(Ticket)` holds a Ticket's key and fits nothing
  else: it is compared with a Ticket's key (`@comment's @ticket is @id`), never with another
  record's key or another record's reference; it is followed to the row it points at
  (`@comment's @ticket's @subject`, §3), which may be gone; and a seeded row's reference must point
  at a seeded row (`comments` row 2 holding ticket 9 when no ticket 9 is seeded is an error).

  **The common operators have types.** A value built with them is typed whole, and a wrong operand
  is an error before any build:

  | Form | Takes | Gives |
  |---|---|---|
  | `@a plus / minus / times @b`, `+ - × *` | numbers | a number (Decimal when either is) |
  | `@a divided by @b`, `/` | numbers | a Decimal (`, rounded down` makes it whole) |
  | `@x trimmed`, `@x in capitals` | text | text |
  | `@x read as a whole number / a decimal` | text | the number; ask first with `@x reads as a decimal (above 0)`, a condition |
  | `@x, rounded (to cents / down / up)` | a number | the number, whole when down/up |
  | `@x as money / a date / a clock` | a number or a moment | text (money: two decimals, no currency sign; write the template `"€ {@x as money}"`) |
  | `the minutes between @a and @b`, `the hours between …` | two moments (DateTime) | an Int (§3b) |
  | `the days between @a and @b` | two days (Date) | an Int (§3b) |
  | `3 days after @today`, `@n hours before @now` (minutes, hours, days, weeks) | a whole number, and a day or a moment (minutes and hours: a moment) | the same kind: a day or a moment (§3b) |
  | `@xs sorted by @due, earliest first, then by @id` | a list of records; fields of its rows | the same list, in that order (§9.19) |
  | `the number of @xs`, `there are 3 @xs` | a list | an Int / a condition |
  | `the sum of @xs's @f`, `the sum of @f over @xs`, `the sum of the @f of @xs` | a list of records with a number field | that number |
  | `the sum of @qty times @price over @xs` | a list of records; a number computed in each row | that number |
  | `@xs's @ys` (a list field of each row) | a list of records | one list: every row's items, in order (a join) |
  | `the highest / lowest @f in @xs` | a list of records | the field's type, or nothing (the list may be empty) |
  | `@x is empty / blank`, `@x contains @y` | text or a list | a condition |
  | `@x exists`, `@x does not exist` | a reference (`@comment's @ticket`) | a condition: whether the row it points at is there |
  | `@x is a valid @Email` | the refined type's base | a condition |
  | `A when C; B when D`, `A when C, otherwise B` | values of one type (in a template: anything shown); every case is said: an `otherwise`, or conditions that name every value of one choice (`… when @f is @A; … when @f is @B`) | that type |
  | `A, or B when there is none` | A of type `T` or `Maybe(T)`, B a `T` | a `T` (a `Maybe(T)` when B is nothing) |
  | `a random @T` | `T` lists its values: a choice, a refined `Int` with `min` and `max`, a code (`count = 6`, §3a) | a `T`, drawn (§3c) |
  | `a random @T not among @xs` | as above, and a list of `T` (`the @code of @waiting`) | a `Maybe(T)` (a `T` when `T` has 2^64 values or more) |
  | `3 random @T`, `@n random @T` | a whole number | a `List(T)` (the values may repeat) |
  | `a random one of @xs` | a list | an item, or nothing (the list may be empty) |
  | `@xs shuffled` | a list | the same items in a random order |
  | `the first 5 of @xs` | a list | a list of at most that many (`the first 5 of @deck shuffled`: five of the shuffled deck) |
  | `its body`, `its body's @f`, `the error`, `its @f`, `that ticket's @f` | an answer, an event, a row | its type |

  Everything else between references is English, left to judgement (and to the examples that prove
  it).

  A derived value has the type its form gives (`the number of …` is an Int, `the @tickets whose …` a
  list of tickets, `the ticket whose …` a ticket or nothing) or the one it declares (`let(total,
  Decimal, "…")`, checked against its form); when neither is known and it is used where its type
  matters, the checker hints (`UNTYPED`) to declare it. A reference followed by more words that compute
  (`@count plus 1`, `@draft, trimmed`) is left alone: this check never guesses — except about
  nothing, below.

  **Nothing is handled before it is used** (Kotlin's null safety). A `Maybe(T)` is not a `T`.
  It comes from a field or state declared so, a lookup (`the ticket whose …`), `the highest / lowest
  …` of a list, and a read through a reference (`@comment's @ticket's @subject`, §3). Where a `T` is
  needed — a number to add, an order (`is above`, also on a row's field in a filter: `whose @due is
  before @today`), text to trim or show (a template's hole, an element's value), a list to count or
  walk, a field or state of type `T`, `increase … by` — a value
  that may be nothing is an error (`NOTHING`), until the sentence handles it, in one of these ways
  only (there is no forced unwrap):

  - **the fallback**: `…, or B when there is none`: B is what the value is then, and must be a `T`;
    under it, nothing propagates through the whole value before it (`@a plus @b's @n, or 0 when
    there is none`). `…, or nothing when there is none` keeps it a `Maybe(T)`, which fits only
    a `Maybe(T)`.
  - **a smart cast**: a condition that asks, `there is a @x` or `there is no @x`, makes it a `T`
    where it holds (a field of the row a sentence is in is named alone: `visibleWhen("there is a
    @due")` in a list row, `the @items whose there is a @due and @due is before @today`) — inside
    the block of `if("there is a @x")`, after an `if("there is no @x")` whose block ends in `stop` (or
    `answer`), in the `else` of `if("there is no @x")`, in the rest of `there is a @x and …`, in the
    other alternative of `A when there is a @x, otherwise B`, and in an element (and the elements
    inside it) that has `visibleWhen("there is a @x")`: it is only shown then. A cast from
    `visibleWhen` reaches values shown inside the element, never the handlers of its buttons. `@x exists` /
    `does not exist` do the same for the row a reference points at, which is then "that ticket"
    (§3), and `if("that ticket does not exist")` holding `answer("404 '…'")` for the row an endpoint's
    request names (§4f); `if("there is no locker in @empty whose …")` holding `stop` does it for `the
    lowest … of the @empty whose …`. A smart cast ends at the first step that may change what it is
    about (`set @x`, `clear @x`, `add`/`remove` on its list, any step for a list asked about): the
    value may be nothing again.
  - **assigning** it to a `Maybe(T)` (`set @chosen to the ticket whose …`).

  `nothing` is a value, never a question: `set @x to nothing`, `from nothing to @A` in a change
  rule, `see(x.body.f, nothing)` in an example. Equality needs none of the above: `@x is 'a'` is false when
  `@x` is nothing and `@x is not 'a'` is true (Kotlin's `==`; the one exception is an access
  condition, §4f), and a row's field in a lookup is compared with the value (`the @tickets whose
  @assignee is nothing`). A derived value may itself be a `Maybe(T)`; it is handled where it is
  used. A sentence the checker cannot type whole is held to the same rule: when it reads a value that
  may be nothing, a lookup or a reference's row, and neither says what then nor sits under a smart
  cast, it is a `NOTHING` error.
- **Comments:** `//` to the end of the line, and `/* … */` (outside strings). Blank lines are ignored.
  In the words of a sentence a `#` stands only inside a text (`'Ticket #4'`).
- Names: element, field and state names are `lowerCamel`; app, record and choice names and
  choice values are `UpperCamel`. Records, choices, refined types and choice values share one
  namespace, so `@Member` names one thing: a choice value named like a type is `DUPLICATE`.
- Strings: `"…"` with `\"`, `\\`, `\n` (a new line) and `\t` (a tab) escapes. Inside a template string `{…}` is a hole.
- Numbers: `12`, `minus(3)`, `2.50`. Durations: `250ms`, `1s`, `2m`, `1h`, `1d`.

## 3. Blocks

After `purpose` and `language`, the block of an app holds these statements, in any order:

```
app(Name) { … }                 // the spec: all that follows stands in its block
purpose("What it is for.")      // first in the block
language(3)                     // then the language
bundle(std.name) { … }          // a library file instead of an app (§4d)
import(std.list)                // reuse a bundle (§4d)
extends(support.helpdesk)       // refine a published app (§4e): override, add to, drop
record(Name) { … }              // a data shape: `has(field, Type)` or `has(field, Type, default)` lines (`record(Ping)`: none; its value is `recordOf()`)
choice(Name, A, B("Bee"), C)    // a closed set of values (one or more); an optional "label" is what users see
choice(Level, Info(wire = "info"), Urgent(wire = "urgent"))   // a wire name: how the value is written in JSON (§4h)
union(Trigger, Daily(wire = "daily"), Weekly(wire = "weekly"))   // one of these records, told apart by `kind` (or `by = type`)
refined(Email, Text, matching = "…")   // a refined type: a base type with one precise rule (§3a)
design { … }                    // optional: how the app looks (§4c)
component(Name, "look")         // optional: a reusable look for sections/elements (§4c)
state { … }                     // what the app remembers: `has(field, Type, default)` or `stored(field, Type, default)` lines
clock(1s)                       // optional: the app receives a tick every interval
derive { … }                    // named values computed from state: `let(name, "sentence")`, or `let(name, Type, "sentence")` (its type, checked)
screen { … }                    // what the user sees, top to bottom (§4)
screen(name, "/path") { … }     // or several screens, each with its address (§4a)
behind(auth, std.http.apiKey) { … }   // an api runs behind a layer (§4j), its params bound in the block
on(verb, element) { … }         // what happens (§5): `step("sentence")` lines
operation(name) { … }           // steps several handlers or endpoints share: a private operation, called with `step("call @name")` (§5)
contract { … }                  // in a service (`profile(api)`): its endpoints' signatures and its events, the first block (§4f)
rules { … }                     // guidance in words: `rule("sentence")` lines; `rules(by = ai) { … }` for rules an LLM wrote
always { … }                    // what must always hold, checked after every step: `see(…)` steps (the screen) and `rule("sentence")` lines (the data, also before and after a step)
example("name") { … }           // proof (§6): steps
```

Types: `Text`, `Int`, `Decimal`, `Bool`, `Date`, `DateTime`, `Instant`, `List(T)`, `Map(T)`, `Json`, `Maybe(T)`, a
record name, a choice name, and `ref(X)` — a field holding record `X`'s key (see the next
paragraph). `Maybe(T)` is a value that may be absent, and works like Kotlin's `T?`: nothing
is what other languages call null or none. Say so instead of using a stand-in such as `0` or `""`
(`has(selected, Maybe(Int), nothing)`, then `visibleWhen("there is a @selected")` and `step("set
@selected to nothing")`). A `Maybe(T)` is not a `T`: wherever a sentence needs a `T`, it says what
happens when there is none (the rules are in §2). On the wire nothing is `null` (§9.18).
`Maybe` holds what stands in its parentheses: `List(Maybe(Text))` is a list of texts that may each
be nothing (an item may be nothing; the list itself is always there). A list that may itself
be absent is written `Maybe(List(Text))` (and a map, `Maybe(Map(Int))`): nothing when there is no
list, and when there is one, none of its items is nothing.
`Instant` is a moment on the world's clock, to the second, in UTC: written
`date("2026-09-24T07:00:00Z")` (in JSON `"2026-09-24T07:00:00Z"`). Use it for moments that other
systems send or that people in other time zones share;
use `DateTime` for the app's own local time. On input every ISO 8601 form with a zone is read into
that one form (`2026-09-24T09:00:00+02:00` is `2026-09-24T07:00:00Z`; a fraction of a second is
dropped), so instants compare and sort as they are written; one without a zone is refused. An
`Instant` is not a `DateTime`: there is no conversion between them yet (it needs a time zone), and
`@now` is a `DateTime`. A spec's own record, choice or type named `Instant` keeps its meaning.
A **union** is a value that is one of several records: `union(Trigger, Daily, Weekly)`, with a
`record(Daily)` that has `at` (a `Clock`) and a `record(Weekly)` that has `day` (a `Day`) and `at`.
On the wire it is the
record's JSON with a tag field, `kind` unless the union says `by = <field>`, whose value is the
variant's name, or its wire name when the union gives them (`Daily(wire = "daily"), Weekly(wire =
"weekly")`; every variant or none). The app reads its own names, as for a choice. A value whose tag
names no variant is refused (`trigger.kind must be one of daily, weekly`). Make one with `a @Weekly
with @day = @Mon and @at = '02:00'` (in a `with` list of a call, put it in parentheses); say in words
what a sentence does with each variant (`for a Daily trigger: …; for a Weekly trigger: …`). In an
example: `call(plan, trigger = recordOf(kind = "weekly", day = "mon", at = "02:00"))` and
`see(plan.body.trigger.kind, "Weekly")`. A variant is a record of its own; it has no field named like the
tag, and a union of unions is not in the language yet (`NOT_YET`).
`Map(T)` holds values by text keys that are not known ahead (a theme's colour per role name:
`has(colors, Map(Color), recordOf())`); on the wire it is a JSON object. Say what a sentence does
with it in words (`the colour for 'primary' in @colors, or 'none'`, `set the colour for @role in
@colors to @color`, `the number of keys in @colors`); in an example, `see(theme.body.primary,
"#334466")` reads a key and `see(theme.body, recordOf())` an empty map. A screen shows what is read
from a map, not the map itself.
`Json` is a value whose shape the spec does not own: whatever JSON another system sends or
expects there (a notification's `actions`, which the host decides; a chat's `answer`; an
action's `payload`, whose shape belongs to another contract). An app holds it (`has(answer,
Maybe(Json), nothing)`, a record's field, a param, a payload), passes it on (`set`, `add … to`,
`call … with`, `publish … with`, `answer … with`) and compares it (`@a is @b`: the same JSON);
it never reads into it: `@answer's @text`, a template hole, `sorted by` it and a sentence about
what is inside are `TYPE`, and a screen does not show it. Any value fits a `Json` (a record of
your own goes out as its JSON: a `List(Action)` where the contract says `Json`), and a `Json`
fits only a `Json`. In JSON it is written as it is, with every object's keys in order (§9.22);
`null` inside it is a value, and a `Json` that is `null` is JSON null, not nothing (a
`Maybe(Json)` reads `null` as nothing, §9.18). In an example, `see(notify.body.actions,
listOf(recordOf(label = "Open", type = "open")))` compares it as JSON, in any key order; the
literal is a `recordOf(…)` or a `listOf(…)`, with a key that is not a name in backticks
(``recordOf(`x-id` = 1)``). A spec's own record,
choice or type named `Json` keeps its meaning.
Literals of the time types: `date("2026-09-24")` (a Date) and `date("2026-09-24 09:00")`
(a DateTime, to the minute, in the app's own local time). In JSON a Date is `"2026-09-24"` and a
DateTime `"2026-09-24T09:00"`; an example compares them as written in the spec
(`see(deposit.body.expiresAt, date("2026-09-27 09:00"))`).

**A reference is declared, not left in a comment.** `has(ticket, ref(Ticket))` says the field holds a
`Ticket`'s key. A record's key is the field declared with `key` (`key(code, Text)`), or else its field named
`id`; the order of the fields never matters. A key is an `Int` or a `Text` (or a refined type of
one) and is always there. The checker resolves and types the reference, so a seeded row must hold a
key of the right type, and a record with no key cannot be referenced (`NO_KEY`).

```intent-excerpt
record(Ticket) {
    has(id, Int)                // the key: the field named `id`
    has(subject, Text)
}

record(Comment) {
    has(ticket, ref(Ticket))    // holds a Ticket's id
    has(body, Text)
}
```

A reference that may be absent is `Maybe(ref(Person))` (nothing: it points at no row; following it
gives nothing, as for a row that is gone).

The field holds the key, not the row. **Following it** reads the row it points at, in the record's
**home list**: the one state field of type `List(Ticket)` (not a derived value, not a component's).
When the app has none or several, the field names it — `has(ticket, ref(Ticket, in = tickets))` — else
following it is an error (`HOME`); holding and comparing the key needs no home. The home's key is
unique: the checker checks the seeded rows (`DUPLICATE`), the harness every step.

- `@comment's @ticket` is the key (compared with a Ticket's key, stored as it is); a following
  `'s @field` reads the row: `@comment's @ticket's @subject`, `its @ticket's @subject`,
  `that comment's @ticket's @status`, `the @subject of @comment's @ticket`, several hops
  (`@book's @author's @country's @name`). Each `'s` is a safe call (Kotlin's `?.`): the row may
  have been removed since, so the value is a `Maybe(T)`, and one `…, or X when there
  is none` at the end covers every hop: `its @ticket's @subject, or '(removed)' when there is none`.
  A chain that starts from a `Maybe(T)` (`@chosen's @subject`) is one too.
- In a condition it is compared as any `Maybe(T)` (§9.12): `the @comments whose @ticket's
  @status is @Open` leaves out the comments whose ticket is gone.
- `@x exists` / `@x does not exist` asks whether the row behind a reference is there (a reference is
  never nothing; its row may be). Inside the block of `if("that comment's @ticket exists")`, and after
  an `if("that comment's @ticket does not exist")` that holds `stop`, the row is there: "that ticket"
  names it, and reads through it need no fallback. `there is a @x` is for a `Maybe(T)`; each is
  refused in the other's place (`TYPE`).
- A write through a reference (`set`, `increase`, `add … to`, `remove … from`) needs the row: only
  where it is known to be there, else `NAV_WRITE`: `if("that comment's @ticket does not exist")`
  holding `stop`, then `step("set the @status of that ticket to @Closed")`.
- Through a list, a chain flattens and drops the missing: `@comments's @ticket's @subject` is the
  subjects of the tickets the comments point at that are there, in the comments' order.

Reading a reference's own row is following it: `the @subject of the ticket whose @id is
@c's @ticket` is written `@c's @ticket's @subject` (`SPELLING`). A lookup
stays the form for everything else (by another field, in another list). Removing a row does not
remove the rows that refer to it (§9.12). A lookup's `@` names the list or derived value it looks
in, and the checker requires it (a typo is `UNKNOWN_NAME`).
Every `state` field needs a default. Literals: `"text"`, numbers, `true`/`false`, `listOf()`,
`nothing`, choice values.

**Stored state.** A field declared with `stored` instead of `has` survives a restart; every other
field starts from its default each time the app starts. Mark what the user would be upset to lose
(their habits, their tickets), not what belongs to one visit (a draft, a filter, an open drawer):

```intent-excerpt
state {
    stored(habits, List(Habit), listOf())
    has(draft, Text, "")
}
```

The harness keeps stored fields: a screen in the browser's local storage, an api in a data file
on the server. The spec's default is used the first time.
Stored fields are restored before `on(start)` runs; `on(start)` sees what the app remembered (§9.20).
When the app's records change, the kept data is **migrated** to the new types rather than reset: a
removed field is dropped, a new `Maybe(T)` field becomes nothing, a new list an empty list;
only a stored field that cannot be migrated at all keeps its default, and the rest is still read.
In examples, `restart` starts the app again (§6), and random sessions restart now and then; after
every restart the harness checks that the stored fields came back exactly as they were. Stored
fields live in the app's own state, not in a component's.

Seed data for a list of records is written as a table, in the field's block, in place of its
default: `columns(…)` names the record fields, and each `row(…)` gives a value for each. Omitted
fields take the record's defaults:

```intent-excerpt
state {
    has(products, List(Product)) {
        columns(name, price, stock)
        row("Apple", 0.40, 10)
        row("Bread", 2.35, 3)
    }
}
```

A cell holds one value, a list of plain values for a `List(Text)` (or `Int`, …) field
(`listOf("Ann", "Ben")`, `listOf()`), or the row's inner list (below): `listOf(recordOf(id = 1,
label = "Milk"), …)`, each record with the inner record's fields (omitted ones take their
defaults), `listOf()` for none, and no two with one key in a row (`DUPLICATE`).

**A list inside a record: parts a row owns.** A record may hold a list of another record: a task's
checklist items, an order's lines, a recipe's ingredients. Use it for parts that are **owned**:
created, shown and removed only through their row, and gone when it is removed. Things that live on
their own or are shared (a ticket's comments, a book's author) are a list of their own with a `ref`
back. An inner record's key is unique **within its row** (two orders may both have line 1): a row
inside a row is named by the path of keys, its row's and its own. The inner record may hold a list
of plain values (`has(tags, List(Text))`) but not a list of records again (a third level is
`NOT_YET`), and a record never holds a list of its own kind (a tree).

```intent-excerpt
record(Item) {
    has(id, Int)
    has(label, Text)
    has(done, Bool, false)
}

record(Task) {
    has(id, Int)
    has(title, Text)
    has(items, List(Item), listOf())
    has(newItem, Text, "")      // what is typed into this task's "New item" field
}

state {
    stored(tasks, List(Task)) {
        columns(id, title, items)
        row(1, "Groceries", listOf(recordOf(id = 1, label = "Milk"), recordOf(id = 2, label = "Eggs", done = true)))
        row(2, "Taxes", listOf())
    }
}
```

A chain through two lists **flattens**, as a join does: `@tasks's @items` is every item of every
task, in order (a `List(Item)`, not a list of lists), so `the number of @tasks's @items whose @done is
false` is a number. A sentence that wants one row's items says `its @items` in that row, or `that
task's @items`. Removing a row removes the rows inside it; a draft that belongs to one row (a text
typed into a field in that row) is a field of the row's record, as above.

## 3a. Refined types

A refined type is a base type with one precise rule. It is defined once, and every build checks
it the same way:

```intent-excerpt
refined(Email, Text, matching = "[^@\s]+@[^@\s]+\.[^@\s]+")    // the whole text must match
refined(Age, Int, min = 0, max = 150)                           // inclusive
refined(Price, Decimal, min = 0)
refined(Title, Text, minLength = 1, maxLength = 80)             // characters; also `maxLength = 80` or `minLength = 1` alone
refined(PickupCode, Text, count = 6, alphabet = "digits")       // a code: exactly 6 characters of an alphabet
```

- Use it like any type: `has(mail, Email)`, `body(email, Email)`, `List(Email)`.
- A pattern is read as it is written (`\d` is a digit, `\s` a space); only `\"` stands for a quote.
- A text's length counts characters (an emoji is one), the same on every target.
- In sentences, "is a valid Email" means exactly the rule. The harness generates the check for
  every target, and builds never write their own.
- The checker checks seed data, defaults and literals against the rule before any build.
- An api answers a value that breaks the rule with `400 {"error": "<name> must be a valid Email"}`.
  A contract that answers a refined type is checked against it too.
- Common ones are in bundles: `import(std.text)` gives `Email`, and `Token` (`count = 32, alphabet =
  "hex digits"`, a secret of 128 bits).

**Codes.** A `Text` with `count = <n>` and `alphabet = "<alphabet>"` is a text of exactly n
characters from an alphabet. Its values are listed, so a value can be drawn from it (§3c). The
alphabets are a closed set:

| Alphabet | Characters | Bits per character |
|---|---|---|
| `"digits"` | `0`–`9` | 3.32 |
| `"hex digits"` | `0`–`9`, `a`–`f` | 4 |
| `"capitals and digits"` | `A`–`Z`, `0`–`9` | 5.17 |
| `"letters and digits"` | `A`–`Z`, `a`–`z`, `0`–`9` | 5.95 |
| `"unambiguous letters and digits"` | 32: `0`–`9` and `A`–`Z` without `I`, `L`, `O`, `U` (Crockford's) | 5 |
| `chars = "…"` (in place of `alphabet`) | the characters given, each once, at least two | log2 of how many |

A code of n characters from k has k^n values: `count = 6, alphabet = "digits"` has 1,000,000 (19.9
bits), `count = 8, alphabet = "unambiguous letters and digits"` 32^8 (40 bits). An `unambiguous` code
is made in capitals and
read forgivingly as input (a request's param, a field checked with `is a valid`): lower case is
accepted, `o` and `O` are read as `0`, `i`, `I`, `l` and `L` as `1`, and hyphens are ignored, so
`"k7mq-or1z"` typed by a person is the code `"K7MQ0R1Z"`. Every other alphabet is read exactly: a
code that must avoid 0, O, 1, I and L altogether lists its characters, `count = 6, chars =
"23456789ABCDEFGHJKMNPQRSTUVWXYZ"`.
The value an app keeps is the normal form: the harness reads a text as the code it is, or nothing,
next to the check. Literals (seed data, defaults, examples) are written in the normal form.

## 3b. Time

A spec reads the clock with `@today` (a Date) and `@now` (a DateTime), in any sentence:

```intent-excerpt
button(done, "Done today") {
    enabledWhen("this habit has no @Done on @today")
}
text(date, "{the weekday of @today} {@today as a date}")
```

- Dates and moments compare and sort as you would expect ("before", "after", "the latest").
  "the weekday of", "as a date" ("4 Sep 2026") and "as a moment" ("4 Sep 2026 09:05") are computed
  the same in every target. Time moves and is measured in words, typed whole:

  | Form | Takes | Gives |
  |---|---|---|
  | `3 minutes after @now`, `@n hours before @now` | a whole number and a moment | a moment |
  | `14 days after @today`, `2 weeks before @due` | a whole number and a day (or a moment) | a day (a moment) |
  | `the day after @today`, `the day before @today` | a day | a day |
  | `the minutes between @a and @b`, `the hours between @a and @b` | two moments | an Int: whole minutes / hours from `@a` to `@b`, counted toward zero (the hours between 09:00 and 10:59 are 1), negative when `@b` comes first |
  | `the days between @a and @b` | two days | an Int: calendar days from `@a` to `@b` |

  The units are minutes, hours, days and weeks (7 days); a day has 24 hours (a moment is local time,
  without daylight saving). Months and years are not units: their length varies, so say the days.
  Minutes and hours move a moment, not a day (`2 hours after @today` is a `TYPE` error), and the days
  between two moments are said as hours or minutes. A value that may be nothing is handled first (§2):
  `the hours between @now and that booking's @start is below 24` reads the hours, not the start.
- **In tests the clock is the harness's.** Every example and random session starts at the same
  moment: `examplesStartAt("2026-09-24 09:00")` (a statement of the app's block; without it, Monday
  2026-01-05 09:00). `wait(1d)`, `wait(2h)`, `wait(15m)` move the clock on and show the screen again.
  With a `clock(…)` tick, `wait` also ticks that often. Random sessions mix in waits too.
- In the browser and on the server, the clock is the local time.

**The size a host shows the app at.** A widget that a host shows small or large declares its sizes,
smallest first, as choice values: `sizes(Compact, Standard)` (a statement of the app's block). The
app reads `@size`, a value of the choice `Size` that statement declares (`@Compact`, `@Standard`),
like it reads the clock, and never stores it:

```intent-excerpt
sizes(Compact, Standard)

screen {
    list(notes, of = Note) {
        visibleWhen("@size is @Standard")
        text(body)
    }
}
```

- The host picks the size, in any case: `globalThis.__intentSize = "standard"` (then an
  `intentsize` event on `window`), or `?size=standard` in the address; otherwise it is the first size.
- In tests every example starts at the first size; the step `size(Standard)` shows the app at another
  size, and random sessions switch sizes too, so both are compared.

**Recurring work** (apis): `every(15m)` runs the steps in its block on that interval, reading
`@now`. On the server it runs on a timer; in tests, whenever a `wait` moves the clock past its
next time (counted from the start), in order, before the next step.

## 3c. Chance

A random value is drawn from a **type that lists its values**: a choice, a refined `Int` with both
`min` and `max` (at most 2^32 values), or a code (`count = 6`, §3a). The type is the space, and
every draw is uniform over it:

```intent-excerpt
refined(Die, Int, min = 1, max = 6)
refined(PickupCode, Text, count = 6, alphabet = "digits")

on(click, roll) {
    step("set @first to a random @Die")
    step("set @second to a random @Die")    // two draws: two values
}

on(click, deal) {
    step("set @hand to the first 5 of @deck shuffled")
}
```

| Form | Gives |
|---|---|
| `a random @T` | a `T` |
| `a random @T not among @xs` | a `T` that is not in the list; a `Maybe(T)` when `T` has fewer than 2^64 values (it can run out), so the sentence says what then |
| `3 random @T` | a `List(T)` of independent values (they may repeat); drawing without repeats is a shuffle: `the first 6 of @balls shuffled` |
| `a random one of @xs` | an item, or nothing for an empty list |
| `@xs shuffled` | the same items in a random order |

- **Each draw is one value.** A draw in a step gives a new value each time the step runs (each row,
  in a `forEach`). To use a value twice, keep it and refer to it: `add an @ApiKey … with @secret =
  a random @Token`, then `answer("201 with … the new api key's @secret")`. A derived value that draws
  (an api's `let(freeCode, "a random @PickupCode not among the @code of @waiting")`) is drawn once per
  event (a request, a click, a tick, a run of recurring work) and keeps that value for the whole
  event: every sentence that reads it in that event gets the same value, also after what it
  excludes has changed. The next event draws again.
- **Uniqueness is asked for, never assumed.** `not among` excludes the values given. A record's key
  filled from a draw says `not among` unless its type has 128 bits or more:

  ```intent-excerpt
  profile(api)

  derive {
      let(freeCode, "a random @PickupCode not among the @code of @waiting")
  }

  endpoint(deposit) {
      if("there is no @freeCode") {
          answer("409 'No pickup code is free'")
      }
      step("add a @Parcel to the end of @parcels with @code = @freeCode, …")
  }
  ```
- **Where draws are.** In handlers, endpoints, recurring work and an api's derived values. The
  screen shows state: a draw in an element, a screen's derived value, an `always` rule or
  `on(start)` is refused. A draw inside a loop inside a loop is not in the language yet.
- **Secure by default, the only kind.** In the browser and on the server every draw comes from the
  platform's cryptographic generator, keyed per event. A screen's draws are secret from other
  people but not from the user of that browser: a code that protects something from other users (an
  invitation, a pickup code) is drawn by a service. Weights, decimals and other distributions are
  not in the language yet.
- **In tests the chance is the harness's.** An example steers the values it needs
  (`steerRandom(Die, 6, 6)`, §6). A draw nothing steered comes from a seed made from the example's name: the same
  in every run and every build, and changed by no other example. Random sessions draw from their
  own seed, lean toward the edges (a range's bounds, an alphabet's first and last character, a value
  already taken, an order kept or reversed), and write a failing session down with `steerRandom`
  steps to paste.

## 4. Screen elements

| Element | Form | Shows | User can |
|---|---|---|---|
| `heading` | `heading("Static text")` | fixed text | — |
| `text` | `text(name)`, `text(name, "template")` or `text(name, is = "sentence")` | a text value | — |
| `field` | `field(name, "Label")` | an editable text box | type |
| `button` | `button(name, "Label")` or `button(name, is = "sentence")` | a button | click |
| `checkbox` | `checkbox(name)` or `checkbox(name, "Label")` | a tick box | toggle |
| `select` | `select(name)` or `select(name, "Label")` | one value of a choice | choose |
| `select … from` | `select(name, from = list.field)` or `select(name, "Label", from = list.field)` | one of the texts `field` of the items in `list`, or none | choose |
| `list` | `list(name, of = Type)` or `list(name, of = Type, is = "sentence")` | rows; children are the row's elements | act on a row |
| `section` | `section(name)` or `section(name, "Title")` | a group; children are elements | — |
| `progress` | `progress(name)`, `progress(name, "Label")`, with `is = "sentence"` or without | a value 0–100 as a bar | — |
| `use` | `use(name, Component)` + `set(…)` bindings in its block | a behaviour component (§4d) | what it offers |

Modifiers, in the element's block:

- `visibleWhen("<sentence>")` — the element (or section) is absent from the screen otherwise. Its value (and
  the values inside a section) is only read while it is visible: `visibleWhen("there is a @x")`
  makes `@x` a value there, not a `Maybe(T)` (§2).
- `enabledWhen("<sentence>")` — buttons only; a disabled button cannot be clicked. An example proves
  that it is disabled with `see(add, disabled)` and never clicks it: the harness refuses the click,
  so no build could pass the step, and the checker refuses it first wherever it can tell (`STEP`).
- `look("<sentence>")` — how this element looks, in words (§4c).

Any element can take `as = <presentation>`: a built-in presentation (below) or a declared
`component`. Presentation changes the look, never the behaviour.

Binding (checked by the compiler):

- `text(x)` alone shows state `x`, derived value `x`, or — inside a list — the row
  item's field `x`. Otherwise it shows a template string (`text(x, "{count} left")`)
  or a sentence (`text(x, is = "…")`).
- Inside a template hole `{…}`: a declared name (`{count}`, `{stepper.value}`), a field of
  the row's item inside a list (`{title}`), a name with a display format (`{total as money}`),
  or a short phrase over declared names (`{the number of attendees}`, `{14 days after @today}`). Keep
  holes short: name longer computations in `derive`. Display formats: `as money` (two
  decimals), `as decimal` (up to 8 decimals), `as clock` (m:ss), `as percent` (a whole number
  and `%`). A hole that can be empty (nothing chosen yet) needs an explicit text for that case.
- `field(x, …)` edits state `x`, which must be `Text`. Typing replaces `x` with the typed text.
- `select(x)` edits state `x`, which must be a choice; its options are the choice values in
  declared order.
- `select(x, from = items.name)` edits state `x`, a `Maybe(Text)` (`has(x, Maybe(Text),
  nothing)`): nothing while none is chosen. Its options are the `name` of every item of `items`, in
  list order; choosing sets `x` to that text. A select that always has a choice may edit a `Text`
  with a default of its own.
- `checkbox(x)` edits state `x` (a `Bool`), or inside a list the row item's `Bool` field
  `x`. Toggling flips it.
- `list(x, of = …)` without `is =` shows state or derived value `x`, which must be a list.
- `list(x, of = Record) { … }` shows the rows of that record (the row's elements are declared inside
  the block). `list(x, of = Text)` (or Int, Decimal, Bool, Date, DateTime) shows each value as a row:
  it has no row elements, so `see(x, rows = N)` is how an example checks it.
- **A list inside a row.** Inside a list row, `list(x, of = R)` without `is =` shows the row item's
  field `x`, which must be a `List(R)` (as `text(x)` shows the row's field `x`; `BAD_BINDING` without
  it, `TYPE` for a list of another record). With `is = "…"` it shows that value, computed per row
  (`list(open, of = Item, is = "its @items whose @done is false")`). Its block holds the inner row's
  elements; they act on that inner row ("that item"), in that outer row ("that task"), and read
  the outer row by that name (`visibleWhen("that task's @done is false")`), the inner one as "its". Rows go two
  levels deep: a list inside a row of an inner list is `NOT_YET`. Without `as =`, the inner list is a
  list inside the row; inside a `table` row it sits in a cell of its own, as a plain stacked list
  (a `table` inside a `table` is `NOT_YET`).

  ```intent-excerpt
  list(tasks, of = Task, as = cards) {
      text(title)
      list(items, of = Item) {
          checkbox(done)
          text(label)
          button(removeItem, "Remove", as = icon)
      }
      field(newItem, "New item")
      button(addItem, "Add")
      text(left, "{the number of its @items whose @done is false} left")
  }
  ```
- Element names are unique within a screen, and two screens may reuse one (`back` on both, §4a):
  the handler (`on(click, back)`) belongs to the name, so both screens share its behaviour. Inside a
  list, row elements have their own scope. A row and the rows of a list inside it share one scope,
  so `on(click, removeItem)` names one element (a name in both is `DUPLICATE`). Sections do not create
  a scope.
- `select(x, from = items.name)` inside an inner row may also take its options from a list field of
  the row around it (`items` is state, a derived value, or a field of the outer row).
- A section title and a field label are fixed text. To show a changing title, use
  `text(x, is = "…", as = title)` as the section's first element.
- `select(x, from = items.name)` shows no option as chosen while `x` is nothing (an empty
  placeholder, never one of the options), or holds a text that is not among them. To un-pick, a
  handler clears it (`clear @x`, or `set @x to nothing`).
- A relation between records is a `ref` field (`has(ticket, ref(Ticket))`, §3): it holds the related
  record's key, and a sentence that needs the row follows the reference (`@comment's @ticket's
  @subject`, §3).
- A filter with an "all" option is its own choice, with its own value names:
  `choice(CategoryFilter, AnyCategory("All"), OnlyBrakes("Brakes"), …)`. Value names are unique
  across the app.

`as = <presentation>` is the element's last value. When the line is long (a long
`is = "…"` sentence), give each value a line of its own:

```intent-excerpt
text(
    places,
    is = "'Full' when its signups reach its capacity, otherwise '{n} places left'",
    as = badge
)
```

## 4a. Several screens

An app with more than one page gives each screen a name and an address; a part of the address
can be a param, declared like an endpoint's:

```intent-excerpt
screen(list, "/") {
    list(tickets, of = Ticket) {
        text(subject)
        button(open, "Open")
    }
}

screen(ticket, "/tickets/{ticketId}") {
    path(ticketId, Int)
    text(title, is = "the @subject of the ticket whose @id is @ticketId, or 'No such ticket' when there is none")
    button(back, "Back")
}

on(click, open) {
    step("go to @ticket with @ticketId = that ticket's @id")
}

on(click, back) {
    step("go back")
}

on(open, ticket) {
    step("increase @visits by 1")
}
```

- `path(x, T)` is the value in the address, `@x` while that screen is shown: an `Int`, a `Text`, a
  `Date` or a `DateTime` (`screen(day, "/day/{day}")` with `path(day, Date)`).
- `go to @screen with @x = …` shows another screen (a new entry in the history); `go back` is the
  back button. Every path param of the screen gone to is given.
- `on(open, <screen>)` runs every time that screen is shown: by a link, by its address, or going
  back. It is where a screen loads what it shows. `on(start)` runs once, before the first.
- State belongs to the app, not to a screen: every screen reads and changes the same state.
- Element names are unique within a screen; two screens may reuse one (`back` on both), and the
  one `on(click, back)` handler serves both. In an example, `see`/`click` name the element on the
  screen the example is on (the checker follows `open`, `goBack` and a button's `go to`).
- The harness keeps where the app is. In the browser that is the address after `#`
  (`index.html#/tickets/3`), with the history and the back button. An address that fits no
  screen shows the first screen; `go back` on the first entry does nothing.
- Examples: `open("/tickets/3")` arrives by address, `goBack` presses the back button, and
  `see(screen, ticket)` / `see(path, "/tickets/3")` check where the app is. Every example starts
  at `/`. Random sessions go back and open the examples' addresses too. The checker follows an
  example's `open`, `goBack` and a clicked button's `go to`, so a `see` of an element that is on
  another screen is an error (the checker names the screen it is on).

## 4b. Platforms

Some work needs no judgement but cannot be written well in sentences: a hash, a format, running a
checker. A **platform** is a contract for such work: it declares operations, and the Intent
installation implements them in reviewed code, never the compiler, so every build calls the same
code. A platform has no body: its block is the contract.

```intent
platform(std.crypto) {
    purpose("Hashes that need exact, reviewed code.")
    language(3)

    operation(sha256, "the hash of the text, as 64 lower-case hex digits") {
        param(text, Text)
        returns(Text)
    }

    example("the standard's test vectors") {
        call(sha256, text = "abc")
        see(sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }
}
```

- An operation is its name and a sentence that says what it gives (the sentence is required: the
  contract is all its user gets to read), and in its block its params (`param(text, Text)`) and
  `returns(Type)`.
- `returns(Type)` says the operation is **done at once and gives a value**: no waiting and no
  failure. The user writes the value in a sentence, by the operation's name:
  `"the @sha256 of the given @source"`. Every operation of a platform has `returns`; one that gives
  nothing back or answers later (`answers`) is not there yet for a platform (`NOT_YET`).
- A platform is built into the app's own build, so a spec gets it with `import`, like a bundle:
  `import(std.crypto)`. `uses` is for a contract whose operations answer later, from a module that
  runs somewhere else (§4i): `uses` of a platform is an error (`BAD_BINDING`).
- In a platform's example `call(sha256, text = "abc")` asks for the operation, and `see(sha256, "…")`
  checks what it last returned (`see(check.ok, true)` a field of it, `see(check.problems, rows = 0)`
  the rows of a list in it).

A platform's examples run against its implementation in the installation's tests. Platforms so far: `std.crypto`
(`sha256`) and `intent.tools` (`check`: a spec's checker result, public names, example
fingerprints and digest, as `intent publish` computes them; a spec with imports is not checked
alone). A **screen** can use a platform too, for example the `@sha256` of what the user types
(`std.crypto` has a reviewed implementation per target, and they give the same results). A platform whose code runs in the harness (like `intent.tools`) is for services
only.

## 4c. Look: design, components, presentations

```intent-excerpt
design {
    look("A calm SaaS admin: light neutral page, white surfaces with a thin border …")
    color(brand, indigo)     // colour roles → Tailwind palettes: brand, neutral, accent,
    color(neutral, slate)    //   success, warning, danger, info
    color(danger, rose)
    font(sans)               // sans | serif | mono
    radius(large)            // none | small | medium | large | xl | full
    density(comfortable)     // compact | comfortable | spacious
}

component(StatCard, "A small uppercase muted label above a large number.", as = card)

screen {
    section(openStat, as = StatCard) {
        text(openLabel, "Open")
        text(openValue, is = "the number of @Open @tickets")
    }
}
```

A component can start from a built-in presentation (`component(StatCard, "…", as = card)`). Its
look sentence then only describes how it differs from that presentation. Every element
shown `as = StatCard` must be able to take that presentation.

Built-in presentations (closed set; each has one meaning):

| Kind | Presentation | Meaning |
|---|---|---|
| section | `main` | the main content column |
| | `sidebar` | a fixed-width column at the left, full height |
| | `header` | a row at the top of its parent: the first element left, the others together on the right |
| | `toolbar` | a row of controls: the first left, the others together on the right, wrapping when needed |
| | `card` | a surface with border, radius, padding; tables, menus, toolbars and footers inside it run edge to edge |
| | `grid` | children in equal columns |
| | `row` | children side by side |
| | `form` | fields stacked with labels above them |
| | `footer` | a row at the bottom of its parent: info left, actions right |
| | `banner` | a full-width strip |
| | `dialog` | a modal centered over a dimmed backdrop, with its title on top |
| | `empty` | a centered "nothing here" block: a muted circle, then its texts stacked |
| | `drawer` | a panel over the right side of the page, full height |
| heading | `title`, `subtitle` | a page or panel title; a smaller title |
| text | `title` | a page or panel title |
| | `caption` | small muted text |
| | `badge` | a small rounded pill |
| | `avatar` | initials in a circle |
| | `alert` | a tinted box with a warning colour |
| | `toast` | a floating message at the bottom right |
| | `stat` | a large number |
| | `code` | monospace text |
| button | `primary` | filled with the brand colour |
| | `secondary` | white with a border |
| | `danger` | filled with the danger colour |
| | `ghost` | no border, no fill |
| | `link` | looks like a text link |
| | `icon` | a small square button; its label is its accessible name |
| select | `tabs`, `chips`, `segmented`, `nav`, `dropdown`, `radio` | one option chosen; `nav` is a vertical menu, `dropdown` a native select |
| checkbox | `toggle` | a switch |
| field | `search` | a search box: its label is the placeholder (no visible label); 20rem wide in a toolbar or header |
| | `textarea`, `password` | |
| list | `table`, `cards`, `grid`, `timeline`, `bars`, `menu` | `bars` is a horizontal bar chart |
| progress | `bar`, `ring` | |

**Dismissing.** A section shown `as = dialog` or `as = drawer` can be dismissed by the user:
Escape inside it (and its backdrop) sends `on(dismiss, <section>)`, and the app says what that does
(`on(dismiss, ask)` holding `step("set @leaving to nothing")`). In an example, `press(Escape)`
dismisses the topmost open dialog or drawer (`press(Escape, in = ask)` names it). Other keys are not
in the language yet (`NOT_YET`). The harness owns a dialog's focus on every target: it is a labelled
modal dialog, focus moves into it when it opens, Tab stays inside it, and focus goes back when it closes.

**Tone.** An element may say what its state *means*, never how that looks: `tone(…)` with one of
`neutral`, `muted`, `info`, `success`, `warning`, `danger`, optionally `when = "<condition>"`, one
per line inside the
element. The first tone whose condition holds is the element's tone; a `tone` without `when` is
the default (without one, an element whose conditions all fail has no tone). The host draws it (a
theme decides what `danger` looks like). With conditions, `view` fills a field beside the element,
`<name>Tone`, with the tone that holds (`null` for none). Prove it with
`see(level, tone = danger)` (or `tone = none`).

```intent-excerpt
text(level, "{left} left", as = badge) {
    tone(danger, when = "@left is 0")
    tone(warning, when = "@left is below 5")
    tone(success)
}
```

Presentations and tones are what a host renders an element by: the screen tree carries them (`as`,
`tone`), and each host's theme gives them their look. Prefer them over `look` words, which only a
styled build reads.

## 4d. Reuse: bundles, imports and behaviour components

A **bundle** is a library file under the project's `lib/`: `lib/std/list.intent.dsl` is the
statement `bundle(std.list) { … }`. It holds records, choices, components and a `design`. State,
screens and behaviour live inside its components. A bundle is proven by its demo app, next to it
(`lib/std/list.demo.intent.dsl`).

```intent-excerpt
import(std.list)                          // everything std.list declares
import(std.list.Pager)                    // one name
import(std.list.Pager, as = TicketPager)  // one name, renamed (a component, a record, a choice or a refined type)
```

All imported names share one namespace; a name declared twice is an error. Renaming a record or
choice also renames the references to it inside that bundle, so two bundles that both declare a
`Ticket` can be used side by side (`import(support.tickets.Ticket, as = Issue)`).

**Import what you use.** A name used in a file (in a sentence, `@Solved`, or as a type,
`has(mine, List(Ticket), listOf())`) must be declared in that file or in a spec the file names itself: `import`,
`uses`, `implements`, `extends`. A name that only arrives through another spec (a contract's own
import, say) is an `IMPORT` error that names the spec to import. So a reader can always find
where a name comes from without leaving the file. A bundle's
`design` becomes the app's design; the app's own `design` lines override it.

**Behaviour components** have their own state, derived values, screen, handlers, rules and `always`
checks. A behaviour component is known by its **contract**, its first block: everything outside the
component reads the contract, and reaches nothing past it.

```intent-excerpt
component(Pager, "The page info on the left; previous and next on the right.", of = T, as = footer) {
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

**The contract** is a list of ports, each with its name, its type and a sentence that says what it
means (the contract is all its user gets to read), and the elements examples may drive:

| In `contract { … }` | Direction | What it is |
|---|---|---|
| `param(size, Int, "how many rows a page has", default = 5)` | in | a value the user gives with `set(size, …)` in `use`; without `default` it must be given |
| `provides(visible, List(T), "the items on the page that is shown")` | out | a value the user reads at any time: `@pager.visible` |
| `operation(goTo, "shows that page") { param(page, Int) }` | in | something the user asks for, at a moment: `step("call @pager.goTo with page = 1")`. It is done at once, within the step that calls it, and gives nothing back |
| `event(pageChanged, Int, "the user went to another page")` | out | something the component announces, at a moment, with what it carries: `on(event, pager.pageChanged) { … }` |
| `screen { text(pageInfo) button(next) slot(body) }` | | the elements an example may drive and check, by kind and name, and the slots a `use` may fill |
| `always { see(visible, rows = atMost(size)) }` | | what holds after every step, said of the provided values and the listed elements |
| `example("never past the last page") { … }` | | a session every implementation of the contract has to pass (below) |

A behaviour component without a contract is an error (`NO_CONTRACT`): its contract is its `contract`
block, or the contract of another file that its first line names (`implements(std.pager)`, below). A
`param` outside the contract is `SYNTAX`. A component that is only a look (§4c) has no contract. An operation that gives a value
(`returns`) or answers later (`answers`) is not there yet for a component (`NOT_YET`).

**The body** is what follows the `contract` block. It is the component's own:

- Every `provides` port has a state value or a derived value of the same name; when the body writes
  its type, it is the contract's.
- Every operation of the contract has exactly one `operation(goTo) { … }` block, with the statements
  of a handler (`step`, `if`, `else`, `forEach`). Its steps read its params as "the given @page";
  `@page` alone is the component's own `page`.
- An `operation(name) { … }` block that the contract does not list is the component's own operation.
  Only its own handlers and operations call it: `step("call @nextPhase")`, or `step("call @rename with
  title = @draft")` when its steps read "the given @title". What several handlers share is written
  this way, once.
- An event is announced by the step `publish @pageChanged with <value>`, and only there: nothing is
  announced by itself, not when a param changes and not when an operation runs. After a step that
  publishes, only steps that publish may follow in that handler or operation (`PUBLISH_LAST`), so an
  event carries the values as the handler left them. A call of an operation that publishes counts as
  a step that publishes.
- The body's `screen` has every element the contract's `screen` lists, of the same kind, and may have
  more. State, derived values, elements, handlers and operations the contract does not name are the
  component's own.
- What the body does not keep of its contract is a `CONTRACT` error on the line that is wrong: a
  provided value without a value, an operation without its block, a listed element that is not there
  or is of another kind, a `publish` of an event the contract does not have.

Inside a component, write its own names and its params with `@` (`@page`, `@items`), so that
every use gets its own copy. The checker warns (`UNSCOPED`) when you don't.

**A component's own examples** stand in its `contract` block, after the ports and the `screen` list,
with the `always` checks that hold after every step. They name the contract's ports and the elements
it lists, and nothing else of the body (`SEALED`): they are the proof of the contract, and every
implementation of it has to pass them. An `example` in the body of a behaviour component is an error
that says where it goes.

```intent-excerpt
component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T) {
    contract {
        param(items, List(T), "the list to show one page at a time")
        param(size, Int, "how many rows a page has", default = 5)
        provides(visible, List(T), "the items on the page that is shown")
        provides(current, Int, "the number of the page that is shown")
        operation(goTo, "shows that page, or the last page when there are fewer") {
            param(page, Int)
        }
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
            click(next)
            see(pageInfo, "Page 2 of 2")
            see(next, disabled)
            call(goTo, page = 1)
            see(visible, listOf(1, 2))
            see(current, 1)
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
```

| Step in a contract's example | Means |
|---|---|
| `given(size, 2)`, `given(items, listOf(1, 2, 3))` | the param has this value in this example. Every `given` stands before the example's first other step (`GIVEN_FIRST`). |
| `call(goTo, page = 1)` | the user asks for the operation, with every param of it: a text, a number, `true` or `false`, `nothing` or a choice value |
| `see(current, 1)`, `see(current, atMost(size))` | a provided value, checked like the value of a text; a check may compare with a param |
| `see(visible, rows = 2)`, `see(visible, rows = atMost(size))`, `see(visible, listOf(1, 2))` | a provided list: how many items it has, or (for a list the givens made) every item in order |
| `see(title, "one", row = 1, of = top)` | a field of one row of a provided list of records |
| `see(pageChanged, 2)`, `see(pageChanged.body, atLeast(2))` | what the last event of that name carried; `see(event, v)` is short for `see(event.body, v)` |
| `see(noted.body.title, "first")` | a field of the record the last event carried |
| `see(pageChanged, absent)` | no event of that name was announced since the example began |
| `click(next)`, `see(pageInfo, "…")`, `see(next, disabled)`, `type`, `toggle`, `choose`, `wait` … | the listed elements, by their own names, as in any example (§6) |

- **A param has a value in every example:** what the example gives, else what `examplesWith` sets, else
  the param's `default`. A param with none of them is `BAD_BINDING` on the example.
- **A type parameter** (`of = T`) is told by the givens, or by `examplesWith`. A list of plain values
  given to `List(T)` makes `T` that plain type: `listOf(1, 2, 3)` is a list of `Int`. All examples of
  one component agree on it (`NOT_YET` otherwise). A list is given to a param of type `List(T)`; for
  rows of a record, declare the record and the rows in `examplesWith` and `set` the param there. An
  empty list (`listOf()`) can be given to any list.
- **`examplesWith { … }`**, in the component after its body, says what the examples need besides
  their givens: sample records and choices, state of the host
  (`has(samples, List(Sample)) { columns(…) row(…) }`, a statement per line), what fills the slots
  (`fill(body) { … }`), and `set(param, value)`: the value for the examples that do not give that
  param. A param that is set to a state value there is given by no example (`NOT_YET`). An example
  may name what `examplesWith` declares: its state, and the elements that fill a slot.
- **`always` in a contract** holds `see` checks of provided values and listed elements. A sentence
  over the data (`rule("…")`) stands in the body's `always` (`NOT_YET` in a contract). A contract's
  `always` needs at least one example.
- A provided value and a listed element of one contract have different names when the contract has
  examples (`DUPLICATE`): `see(name, …)` could mean either.

**The host.** Nobody writes the app the examples run in: the compiler writes it from the contract and
its examples, one host app per component, and checks it with the spec that declares the component.
`intent expand <spec> --host <Component>` prints it. It is an ordinary app that uses the component
once, so it is built and verified like any app (`intent build <bundle>` builds the host of every
component of the bundle; for an app, the hosts of its own components after the app):

| In the examples | In the host |
|---|---|
| a param some example gives | a state value, bound in the `use`; the first example's givens are how the host starts, and each further set of givens is a button whose handler sets them (the example's leading `given` steps are one click on it) |
| a param no example gives | bound in the `use` as `examplesWith` sets it, or left to its default |
| a list of plain values given to `List(T)` | rows of a record the host declares, with one field `value` |
| each distinct `call(op, p = v)` | a button whose handler is the step `call @it.op with p = v`; the `call` step is a click on it |
| a provided value | a text that shows it; a list that shows its items (a record's fields) for a provided list |
| an event | a state value `Maybe(T)` that the host's `on(event, it.name)` sets to what the event carried, and an element that shows it when there is one: `absent` is "not shown" |
| the contract's `always` | the host's `always`, on those elements |

Every line of the host is a line of the spec that declares the component: a failure, a checker
message and the build's source map lead to the step of the contract's example (or to the port) it
stands for. A contract's examples and `always` checks are part of the bundle's version: a changed
example or a removed check is a major version, a new one a minor version. A port that no example of
its contract reaches (an operation never called, a provided value or an event never seen, a listed
element never named) is a hint, `CONTRACT_UNPROVEN`; so is a bundle's component whose contract has
no example at all. A demo app still proves how components work together.

`examplesWith` and the examples of a component whose params are all given by `examplesWith`:

```intent-excerpt
component(Stepper) {
    contract {
        param(highest, Int, "the highest value the number can reach", default = 10)
        provides(value, Int, "the number as it stands")
        screen {
            button(down)
            text(shown)
            button(up)
        }
        example("never past its bounds") {
            see(value, 0)
            click(up)
            click(up)
            see(shown, "2")
            see(value, 2)
            see(up, disabled)
        }
    }
    state {
        has(value, Int, 0)
    }
    screen {
        button(down, "−", as = icon) {
            enabledWhen("@value is above 0")
        }
        text(shown, "{value}", as = stat)
        button(up, "+", as = icon) {
            enabledWhen("@value is below @highest")
        }
    }
    on(click, down) {
        step("decrease @value by 1")
    }
    on(click, up) {
        step("increase @value by 1")
    }
    examplesWith {
        set(highest, 2)
    }
}
```

**A contract in a file of its own.** When a second library should be able to take a component's
place, the contract does not stand in the component: it is a file of its own, and every component that
keeps it names it.

```
contract(std.pager, of = T) {
    purpose("One page of a long list at a time, with a way to ask for a page.")
    language(3)

    param(items, List(T), "the list to show one page at a time")
    param(size, Int, "how many rows a page has", default = 5)
    provides(visible, List(T), "the items on the page that is shown")
    provides(current, Int, "the number of the page that is shown")
    operation(goTo, "shows that page: the first page for a number below 1, the last when there are fewer") {
        param(page, Int)
    }
    screen {
        text(pageInfo)
        button(previous)
        button(next)
    }
    always {
        see(visible, rows = atMost(size))
    }
    example("the first page") {
        given(items, listOf(1, 2, 3, 4, 5))
        given(size, 2)
        see(pageInfo, "Page 1 of 3")
        see(visible, listOf(1, 2))
        see(previous, disabled)
    }
}
```

```
bundle(std.list) {
    purpose("Showing long lists in pieces.")
    language(3)

    component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
        implements(std.pager)
        state {
            has(page, Int, 1)
        }
        derive {
            let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, "@page, but at least 1 and at most @pageCount")
            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
        }
        screen {
            text(pageInfo, "Page {current} of {pageCount}")
            button(previous, "Previous") {
                enabledWhen("@current is above 1")
            }
            button(next, "Next") {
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

- **What the file holds.** Exactly what a component's `contract` block holds, at the top of the
  file's block: `param`, `provides`, `operation`, `event`, `screen`, `always` and its examples. Before
  them its `purpose` and its `language`, and the records and choices its ports name: declared in the
  file (`record`, `choice`), or imported. Its type parameters stand on its first line
  (`contract(std.pager, of = T)`).
- **Where it lives.** Where the contract of a service lives (§4h): `contract(std.pager)` is
  `lib/std/pager.intent.dsl`, it is locked like a bundle, and it is always named, never given as a
  path. It is never imported (`BAD_BINDING`): an app imports the bundle that holds a component.
- **One kind.** A contract of its own holds the ports of a component (`param`, `provides`,
  `operation`, `screen`) or the ports of a service (`endpoint`, §4h), never both: the line that does
  not belong is `SYNTAX`. An `event` stands in either.
- **`implements(area.name)`** is the first line of the component and takes the place of the
  `contract` block. A component has exactly one contract: both is `DUPLICATE`, neither is
  `NO_CONTRACT`. The component has the type parameters of its contract, by the same names
  (`CONTRACT` otherwise). A name that is no contract, or the contract of a service, is `BAD_BINDING`.
- **Everything else is as with a block.** The body keeps every port: what it leaves out is
  `CONTRACT`, said at the component's `implements` line with the file and line of the contract's port;
  a value of another type is said at the body's own line. Nothing outside reaches past the contract
  (`SEALED`). The contract's examples run in a host built for each component that implements it, and a
  failing step leads to its own line, in the contract's file. `examplesWith` stays in the component:
  what the examples run with is the implementation's.
- **Checked on its own,** a contract says what is wrong with its form, with the params its examples
  give and with the operations they call. Whether a host can hold the examples is said when a
  component implements it, on the contract's lines.
- **Two libraries, one contract.** Each library holds a component of the same name that implements
  it, with a body of its own. An app takes the other one by changing its `import` line; nothing else in
  the app changes, because all it names is the contract. Importing both is `DUPLICATE`, as for any
  name, until one is renamed: `import(ui.paging.Pager, as = RowPager)`.

**Using a component.** An app places a component with `use`, by a name of its own, and what it can
write about it is this, and nothing else:

| The app wants to | Writes | Where |
|---|---|---|
| give a param | `set(items, sorted)` | in the block of `use` |
| read a provided value | `@pager.visible` | in any sentence |
| ask for an operation | `step("call @pager.goTo with page = 1")` | in a handler, as a step of its own |
| react to an event | `on(event, pager.pageChanged) { … }`, where "its body" is what the event carries | as a handler |
| fill a slot | `fill(body) { … }` | in the block of `use` |
| drive it in an example | `click(pager.next)`, `see(pager.pageInfo, "Page 2 of 2")` | in an example or `always`, for the elements the contract lists |

```intent-excerpt
screen {
    list(shown, of = Ticket, is = "@pager.visible", as = table) {
        text(subject)
    }
    use(pager, Pager) {
        set(items, sorted)
        set(size, 5)
    }
}

on(type, search) {
    step("call @pager.goTo with page = 1")
}

on(event, pager.pageChanged) {
    step("set @lastPage to its body")
}

example("paging") {
    click(pager.next)
    see(pager.pageInfo, "Page 2 of 2")
}
```

- A binding value (`set(items, sorted)`) is a name or a literal, without `@`.
- A call is a step of its own: `call @pager.goTo with page = 1`, with a value for every param of the
  operation (`with page = 1, size = @n`); a value is a literal, a name or a phrase. The operation's
  steps happen within that step, so the step after it sees what they did.
- The handler of an event runs where the event is published, after the component's own steps. When
  the app has no handler for an event, nothing happens. A call that leads back to itself, through
  operations and handlers of events, is an error (`CYCLE`).
- **Sealed.** Everything else of the component is its own, and reaching for it is a `SEALED` error
  that names what the contract offers instead: `@pager.page` in a sentence, a template hole, `is =`,
  `visibleWhen`, `enabledWhen` or as what a step sets, clears or increases ("`page` is not in the
  contract of `Pager`; it offers the operation `goTo`"); a provided value as what a step changes; a
  handler on one of its elements (`on(click, pager.next)`: react to its events instead); an example
  that clicks or sees an element the contract does not list; a `fill` of a slot it does not list; a
  call of an operation that is the component's own.

A `use` can also take `visibleWhen("…")` and `look("…")`, like any element; they are the app's own,
about the component as a whole:

```intent-excerpt
use(pager, Pager) {
    set(items, sorted)
    visibleWhen("@sorted is not empty")
}
```

The look of a bundle component's elements belongs to the bundle; an app cannot restyle
them one by one. Change the design, or propose a change to the bundle.

**Type parameters and slots.** A component may have type parameters (`component(Table, of = T)`):
each `use` tells them by what it sets (`set(rows, people)`, a `List(Person)`, makes `T` Person), and
a value of the wrong type is a `TYPE` error on its line. A `slot` is a place in the component's
screen that the using app fills with its own elements (`slot(body)`; a slot with elements in a block
of its own shows those when the app gives none). The contract's `screen` lists the slots a `use` may
fill, and the app fills one in its `use` block, with `fill` and the slot's name:

```intent-excerpt
component(Table, of = T) {
    contract {
        param(rows, List(T), "the rows to show")
        screen {
            list(shown)
            slot(cells)
        }
    }
    screen {
        list(shown, of = T, is = "@rows", as = table) {
            slot(cells, "what each row shows")
        }
    }
}
component(Dialog, as = dialog) {
    contract {
        param(question, Text, "what the dialog asks")
        screen {
            text(title)
            slot(body)
            slot(actions)
        }
    }
    screen {
        text(title, "{question}", as = title)
        slot(body)
        slot(actions)
    }
}

screen {
    use(team, Table) {
        set(rows, people)
        fill(cells) {
            text(name)
            button(remove, "Remove", as = danger)
        }
    }
    use(ask, Dialog) {
        set(question, "Remove this person?")
        fill(body) {
            field(reason, "Reason")
        }
        fill(actions) {
            button(confirm, "Remove", as = danger)
        }
        visibleWhen("there is a @leaving")
    }
}
```

What fills a slot is the app's: its names stay unqualified (`reason`, `confirm`, `remove`), its
handlers are the app's (`on(click, confirm)`), and its sentences read the app's names (in a row slot,
the row's fields). A slot left empty is a `BAD_BINDING` error, a slot the component does not have
`UNKNOWN_NAME`.

**Pinned.** Every bundle a spec uses is pinned by its content: a bundle that changed is reviewed
before a build uses it, so a build never picks up a library change silently.

**The language line.** A spec says the language it is written in, on a line of its own right after
its purpose (`app(Chores) {`, its `purpose("…")` lines, then the language), before anything else:
`language(3)`. Every spec has the line (`SYNTAX` without it). The compiler reads language 3: another
number is the one error of that spec (`LANGUAGE`), on that line. A spec an app names (an import, a
contract, a base) says `language(3)` too; one that does not is a `LANGUAGE` error on the line that
names it.

**Notes.** A comment at the end of a line (`has(remaining, Int, 1500)  // seconds left`) is a note:
the compiler reads it too. A comment on a line of its own is only for people.

The compiler reads the app expanded (`intent expand` prints it): imports resolved, components placed,
and each line marked with where it came from. There a component's names are qualified, and the
expanded spec says so on its first line:

```
// expanded by intent expand: components are inlined, their names qualified (pager.next)
app(Helpdesk) {
    …
    record(Ticket) {  // from lib/support/tickets.intent.dsl:8
    …
        has(pager.page, Int, 1)  // the page asked for — from lib/std/list.intent.dsl:21
    …
        let(pager.pageCount, "the number of @sorted divided by 5, rounded up, but at least 1")  // from lib/std/list.intent.dsl:24
    …
            button(pager.next, "Next", as = secondary) {  // from lib/std/list.intent.dsl:33
                enabledWhen("@pager.current is below @pager.pageCount")
            }
    …
    on(click, pager.next) {  // from lib/std/list.intent.dsl:43
```

An author never declares a qualified name (`SYNTAX`; only a spec with that first line may): it is
declared inside its component. In the expanded spec a call of an operation reads as the operation's
steps, with "the given @page" as the call gave it (in parentheses when it is more than a literal or a
name), and a `publish` reads as the steps of the app's handler for that event, with "its body" as the
step gave it.

## 4e. Refinement: improving someone else's app

A published app (an `app` file in `lib/`, such as `support.helpdesk`) can be the base
of another spec. The new spec starts as a copy of the base and names every change:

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
        text(slaNote, "Urgent tickets are answered within the hour.", as = caption)
    }

    dropExample("paging")  // pages follow priority order now

    example("paging in priority order") {
        click(pager.next)
        see(ticketId, "#7", row = 1)
    }
}
```

- `override { … }` holds the one thing it replaces, by name: an element (`text(pageTitle, …)`), a
  derived value (`let(…)`), a state field (`has(…)`), a handler (`on(<verb>, <element>) { … }`) or a
  component (`component(…) { … }`).
- `addTo(<section>)`, or `addTo(<section>, after = <element>)`, places new elements. A refining spec
  has no `screen` block. New state, derived values, handlers, rules, `always` checks and examples are
  declared as usual and are added to the base's.
- `dropElement(x)`, `dropExample("…")` and `dropHandler(click, x)` remove a part.
- **The base's proofs still apply.** Every base example and `always` check runs on the new
  spec, unless it is dropped. The checker warns (`OVERRIDES_PROOF`) when a base example
  checks something you changed; the compiler reports `SPEC CONFLICT` when an override breaks
  a base example in a less direct way.
- **The base is pinned**, with a fingerprint of every part you override. When the base changes,
  the check stops and marks each override whose base part changed, so you review exactly those.
- As deep as the chain: a base may extend another published app; its own refinement is applied
  first, and every app in the chain is locked. A chain that comes back to itself is an error.
- An `override` of a component also replaces a component the base imports from a bundle: every `use` of it
  in the base gets the override.
- A component of the base is sealed for a refinement too: `override`, `addTo`, `dropElement` and
  `dropHandler` do not reach into it (`SEALED`: `pager.next` is the component's own). A refinement
  replaces the whole component (`override { component(Pager) { … } }`), or the `use` that places it.
- An override that many specs make is a sign that the base is missing something (a param,
  a rule); propose it to the base's author.

## 4f. The api profile

A spec with `profile(api)` describes an HTTP service instead of a screen. Its vocabulary is
the `api` profile (a spec itself, like the screen profile `ui`). Records, choices, state, derive, rules, `always`,
examples, imports and refinement work as everywhere else.

```intent-excerpt
app(TicketsApi) {
    purpose("The support desk's tickets over HTTP.")
    language(3)
    profile(api)
    import(support.tickets)

    contract {
        endpoint(createTicket, POST, "/tickets", "makes a ticket") {
            body(subject, Text)
            body(customer, Text)
            body(priority, Priority)
            answers(201, Ticket)
            answers(400, Problem)
        }
    }

    endpoint(createTicket) {
        if("@subject, trimmed, is blank") {
            answer("400 'Subject is required'")
        }
        step("add a @Ticket to the end of @tickets with @id = @nextId, …")
        step("increase @nextId by 1")
        answer("201 with the new ticket")
    }

    example("creating a ticket") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        see(createTicket.status, 201)
        see(createTicket.body.id, 9)
        see(listTickets.`body[1]`.id, 9)  // after `call(listTickets)`; lists count from 1
    }
}
```

- **A service starts with its contract.** The `contract` block is the app's first block, after `purpose`,
  `language`, `profile` and the imports: it lists every endpoint with its method, its path, a sentence that
  says what it does, its params and its answers, and every event with its payload and its sentence
  (`event(ticketCreated, Ticket, "a ticket was created, by anyone")`). It is all a caller gets to read. What
  happens stands after it, in one `endpoint(<name>) { … }` block per endpoint, with the steps only. An
  endpoint's method and path outside the block, or an event outside it, is a `SYNTAX` error that shows where
  it goes; a body the contract does not list, a contract endpoint without a body, and a param or an answer
  in a body are `CONTRACT` errors. `everyEndpoint`, `access`, `behind` and the rest stand outside the block.
  A service has one contract: this block, or the contract of another file that it names with `implements`
  (§4h), never both (`DUPLICATE`).
- A path is `/` and then letters, digits, `. _ ~ - /` and `{x}` holes (`"/tickets/{id}/solve"`);
  anything else is a query or body param (`SYNTAX`). The same holds for a screen's path.
- `path(x, T)` (appears in the path as `{x}`), `query(x, T)` and `body(x, T)` are the input; a path
  param is an `Int`, a `Text`, a `Date`, a `DateTime`, a refined type of one (a code: `path(code,
  BookingCode)`) or a `ref`. `answers(<status>, <Type>)` says what it answers, one line per status
  (`answers(201, Ticket)`, `answers(200, List(Ticket))`, `answers(404, Problem)`, `answers(204)` without a
  body; `Problem` is built in: `{ "error": "…" }`). `everyEndpoint { answers(401, Problem) }` adds a status
  to every endpoint, in a contract or in an api that has none.
  Steps are sentences, as in handlers; what the endpoint answers is an `answer`: `answer("200 with
  …")`, `answer("404 '…'")` (which ends the endpoint), inside `if("<condition>") { … }` where it applies.
- **The row a request names.** A param that holds a row's key is a reference, `path(id,
  ref(Ticket))` (on the wire the Ticket's key; in the query or the body too: `body(slotId, ref(Slot))`, then
  "that slot"). The endpoint asks whether the row is there, `if("that ticket does not exist") {
  answer("404 'No such ticket'") }` (the answer on a line of its own), and after it "that ticket" is the row (a
  smart cast, §2): `step("set that ticket's @status to @Solved")`, `answer("200 with that ticket")`. Reading
  it before asking is a `NOTHING` error.
  In a step, `@x` is the param, and `@path.x` / `@query.x` / `@body.x` say which part it is —
  useful when a field has the same name (`the ticket whose @id is @path.id`); the checker refuses
  the wrong part.
- The harness routes requests and checks their input before the service sees them. It answers
  these itself, with fixed messages: `404 {"error":"Not found"}`, `405 {"error":"Method not
  allowed"}`, `400 {"error":"<name> is required"}` and `400 {"error":"<name> must be <type>"}`
  (§9.18). Refusals written in the spec have the same shape: `{"error": "…"}`.
- `call(x, a = 1, b = "…")` sends a request, and `see(x.status, …)` / `see(x.body.<path>, …)` check the
  latest answer of `x`; an item of a list is a part in backticks (``see(x.`body[1]`.id, 9)``).
  `see(x.body, rows = N)`, numeric checks (`see(x.status, below(500))`) and a check of every row
  (`see(id, atLeast(1), every = x.body)`) work on
  lists. A param left out of a `call` is not sent, which tests the harness's `is required` answer.
  A value is a literal, a list `listOf(a, b)`, or a record `recordOf(bundle = "std.list", minimum = "1.0")`
  (`needs = listOf(recordOf(bundle = "std.list", minimum = "1.0"))`); the checker matches records' fields
  with the param's type.
- A fresh secret is a draw (§3c): `a random @Token` (`import(std.text)`: 32 hex characters, 128
  bits), drawn once and referred to after.
- A code in a request (a path, query or body param of a code type, §3a) is read as its alphabet
  says, and the endpoint sees its normal form; one that is not a code is answered `400 {"error":
  "<name> must be a valid <Type>"}`. In JSON a code is a string.
- A build is an HTTP server plus the same pure handler under test. Every answer can name the spec
  line that gave it (the step that answers that status, the endpoint, or the layer that refused),
  and every element, handler, step, endpoint, event, layer, rule and example is mapped to its file
  and line. Twin compilation, examples, `always` and random call sessions work as for screens.
- Headers: ``call(x, header(`x-api-key`, "…"), a = 1)`` sends a request header;
  `see(x.header.vary, "origin")` and `see(x.header.vary, absent)` check an answer's header
  (names are lower case; one that is not an identifier stands in backticks). `see(x.body.due, nothing)` checks a value that is nothing (it is written,
  as `null`); `absent` is for a header, an event (`see(ticketCreated, absent)`) and a path
  outside the answer's declared type, and on a declared field it is a `STEP` error.
- A raw request, for what is not an endpoint (a preflight, an unknown path):
  `request(OPTIONS, "/tickets", header(origin, "…"), query(status, Open), body(text, "…"))`,
  then `see(request.status, …)`, `see(request.header.<name>, …)`, `see(request.body…, …)`.

**Access: who may do what.** Who is calling is a layer's to say (`std.http.apiKey` provides
`@caller`, §4j); what they may do is the api's `access` block. Its rules are declared once, checked
before any build, and enforced by the harness on the server before the endpoint runs: an endpoint
never checks who calls, and no build writes an access check of its own.

```intent-excerpt
choice(Role, Agent, Lead)

record(Grant) {
    has(who, Text)  // a caller, as the key layer names them
    has(role, Role)
}

state {
    stored(grants, List(Grant)) {
        columns(who, role)
        row("Ann", Agent)
        row("Lin", Lead)
    }
}

access {
    roles(grants)
    rule("anyone, without a key, may call @health")
    rule("any caller may call @me")
    rule("an @Agent may call @myTickets, @takeTicket and @addComment")
    rule("an @Agent may call @solveTicket when that ticket's @assignee is the @caller: 'Only the assignee can solve this ticket'")
    rule("a @Lead may call every endpoint")
    rule("no one may call @reopenTicket when that ticket's @status is @Archived: 'Archived tickets stay closed'")
    rule("an @Agent may hear @ticketAssigned when its body's @assignee is the @caller")
    rule("a @Lead may hear every event")
}
```

- **Roles are data.** `roles(grants)` names a state list of records with a `who` of type `Text` and exactly
  one field whose type is a choice (the roles). A caller holds the role of every grant whose `who`
  is the caller; a person with several roles has several grants. Grants are read on every request,
  so a role an endpoint grants or revokes counts from the next request on. Separation of duty is an
  `always` sentence over them (`rule("no two @grants have the same @who with one @Clerk and the
  other @Approver")`).
- **Permits**, each a sentence in a `rule("…")`: `anyone, without a key, may call …` (no key needed; no condition), `any caller may
  call …` (any key holder), `any caller with a role may call …` (a key holder who holds any grant),
  `a @Role may call …` (`a @Clerk or an @Approver`, `a @Clerk, an @Approver or a @Lead`). The
  endpoints are `@a`, `@a and @b`, `@a, @b and @c`, or `every endpoint`. Events are heard: `may hear
  @event`, `may hear every event`.
- **Forbids:** `no one may call <endpoints> when <condition>`. A forbid that holds refuses, whatever
  permits. A forbid always has a condition.
- **Default deny.** In an api with an `access` block, a request no rule permits is refused (also to
  an endpoint added later), and an event no rule lets a caller hear reaches no stream of theirs.
- **The refusal.** A known caller gets `403 {"error": …}` with the message after the rule's `:` (a
  text in single quotes) — the
  forbid's that holds, or else that of a permit that covers the caller but whose condition does not
  hold — and `"Not allowed"` otherwise. A request without a key gets the key layer's `401`, except
  where `anyone, without a key, may` call. The contract declares both: `everyEndpoint { answers(401,
  Problem) }` and `everyEndpoint { answers(403, Problem) }`.
- **The order:** the layers (the key), the route and its input (404, 405, 400), access, then a
  remembered answer (`idempotency-key`, §4h) and the endpoint. A refused request changes nothing:
  no state, no events, no calls. A caller whose role was revoked does not get a remembered answer
  back.

**A condition is typed whole**, so the harness can enforce it: one of these forms, joined with
`and` (for "or", write a second rule).

| Form | Example |
|---|---|
| a field of the row is (not) the caller | `that ticket's @assignee is the @caller`, `that expense's @submitter is not the @caller` |
| the caller is (not) in a list field of the row | `the @caller is in that project's @members` |
| a choice field of the row has a value | `that ticket's @status is @Archived`, `that payout's @status is not @Requested` |
| a param compared with a literal or a state field | `@amount is at most 100000`, `@amount is at most @approvalLimit`, `@kind is @Refund` |
| a field of an event's payload is the caller | `its body's @assignee is the @caller`, `the @caller is in its body's @watchers` |

- **The row.** "that ticket" is the row the endpoint names with a `ref` param, `path(id,
  ref(Ticket))`. A path through the row may follow references (`that ticket's @project's @owner`), each
  looked up in its record's home list (§3).
- **Nothing is undecided.** In an access condition a value that is nothing — a `Maybe(T)`
  field, an absent param, a reference to a row that is gone, a request without a key (it has no
  caller) — makes the condition undecided, not false: a permit does not hold and a forbid does
  (fail securely). This is the one place §9.12's Kotlin equality does not apply: `that ticket's
  @assignee is not the @caller` on an unassigned ticket is not true, so it refuses; write a second
  rule if that case must be let through. An order (`is at most`) on a `Maybe(T)` is a
  `NOTHING` error.
- **Nothing to protect.** The exception: when the `ref` param's key finds no row, the row's
  conditions do not refuse (a permit's hold, a forbid's do not), and the endpoint answers for the
  missing row itself (404). The role part still applies. A request let through only that way whose
  endpoint then answers 2xx with that row there (it made it, or found it) is refused (403), and
  nothing it did is kept.

**The audit.** The harness logs every refusal (the key layer's 401s too, with no caller and the
layer's line as the rule) and every permitted request with a method that changes something: `at` (the clock), `caller`, `endpoint`, `decision` (`allowed` or `refused`),
`rules` (the rules that decided, as `file:line`), `status`, and the idempotency key when there is
one; never a key's secret. On the server it is kept with the stored state of the same request; no
endpoint reads or changes it. Examples read
it: `see(audit, rows = 2)`, ``see(`audit[1]`.caller, "Ann")``, ``see(`audit[2]`.decision, "refused")``
(entries count from 1). An example may pin the rule that decided by its line,
``see(`audit[2]`.rules, "[\"payouts-api.intent.dsl:98\"]")``: the file as the checker's messages name
it, and the line of the `rule(…)` (for a request the key layer refused, the line of that layer). A
line of the spec that is neither is a `STEP` error on the example, with the rules and their lines:
lines move when a spec is edited.

**Events, per listener.** On `GET /events` each event goes only to the streams whose caller may hear
it. With an `access` block the stream itself needs no rule. Before every event a stream passes the
layers again with the request that opened it: a stream whose key was revoked since is closed.

**Acting as someone.** `call(solveTicket, as("Ann"), id = 4)` makes the call with Ann's key (the key
layer says how: `actsAs`, §4j). A call without `as(…)` and without a key header is anonymous, and
``header(`x-api-key`, "…")`` still sends a key of the example's own (a wrong one, say). Random sessions
call as each caller the examples act as, as every key's owner (a key without a grant too) and
anonymously, and check after every call that a refused one changed nothing.

## 4g. Jobs: an app without a screen

A **job** (`profile(job)`) is an app that nobody looks at: an agent or a background worker. It has
state, `uses` apis (calls, answers, events, the agreement), `on(start)`, `on(event, …)`, a `clock` and
`on(tick)`, rules, `always` and examples, and no `screen` and no endpoints.

```intent-excerpt
app(UrgentWatch) {
    purpose("Passes urgent alerts on to the on-call channel.")
    language(3)
    profile(job)
    import(notify.alerts)

    uses(notify.alertsApi, as = alerts, only = listOf(raise, alertRaised))

    examplesWith {
        wire(alerts, "services/alerts-api.intent.dsl")
    }

    state {
        stored(passedOn, Int, 0)
    }

    on(event, alerts.alertRaised) {
        if("its body's @level is @Urgent") {
            step("increase @passedOn by 1")
            step("call @alerts.raise with @text = \"On-call told: {its body's @text}\" and @level = @Info")
        }
    }

    example("an urgent alert is passed on") {
        call(alerts.raise, text = "Disk full", level = Urgent)
        see(passedOn, 1)
    }
}
```

- **What a job shows is its state.** The harness gives it a screen of its state fields (a `text`
  per value, a `list` per list with its rows' plain fields), so examples `see` state by name
  (`see(passedOn, 1)`, `see(told, rows = 2)`), and twin builds and random sessions compare it as for
  any app. The expanded spec shows that screen as a comment; nobody writes it.
- **Its entry** is `job.mjs` (the TypeScript target writes it): an ES
  module whose default export is `{ run }`. The host imports it,
  sets its transport (`globalThis.__intentTransport`) if calls do not go
  over HTTP, and calls `run({ event: { event: "alerts.alertRaised", body } })` per event, or `run()`
  to let it start. `run` resolves with the job's data once every call the event set off has been
  answered. The browser entry (`index.html`) still works and shows the state, for debugging.

## 4h. Contracts: what goes over the wire

**Wire names.** A choice value is written in JSON as its own name (`"Urgent"`), unless the choice
gives every value a wire name (`choice(Level, Info(wire = "info"), Urgent(wire = "urgent"))`), for an api whose
names are already fixed. The harness translates at the edge: requests, answers and events carry the
wire names; the app, its examples, its stored data and its screen use the spec's names. A request
with an unknown name is refused with the wire names (`level must be one of info, urgent`).

A **contract** is a publishable file that says what a service accepts and answers, and nothing
about how. (A contract of its own is of one kind: this section is about the contract of a service; the
contract of a component, which holds `param`, `provides`, `operation` and `screen`, is in §4d.) It holds records, choices, endpoint signatures with every status they may answer,
events, and examples. The app that provides the service `implements` it and writes only behaviour:
one `endpoint(<name>) { … }` block per endpoint, with its steps. A service whose contract no other
spec names writes the same signatures and events in its own `contract` block (§4f); either way an
endpoint's body looks the same.

**Every endpoint and every event has a sentence.** It is the last value of its line, and it says what
the endpoint does, or what happened, in plain words: `endpoint(createTicket, POST, "/tickets", "makes a
ticket and announces it")`, `event(ticketCreated, Ticket, "a ticket was created, by anyone")`. The
contract is all its user gets to read, so a port without its sentence is an error (`SYNTAX`, with the
line to write). The sentence is for the reader: it changes nothing a build does. `path`, `query`,
`body` and `answers` lines may end in a comment.

**Where a contract lives.** Like a bundle, a contract is a file in the project's `lib/`, one area
deep: `contract(support.ticketsApi)` is `lib/support/ticketsApi.intent.dsl`. It is locked like a bundle
(`intent lock`), and it is always named, never given as a path: `implements(support.ticketsApi)` in
the service, `uses(support.ticketsApi, as = tickets)` in a screen or job that calls it. Its records,
choices and refined types come with that line; a contract is never imported (`import` is for
bundles: import the domain bundle a contract imports when you use its names yourself). The service
and the screens that call it are apps, anywhere outside `lib/`; a `wire` line names the service's
file from the project's root (`wire(tickets, "services/tickets-api.intent.dsl")`, §4i).

```intent-excerpt
contract(support.ticketsApi) {
    purpose("The support desk's tickets over HTTP: what clients send, and what they get back.")
    language(3)
    import(support.tickets)

    event(ticketCreated, Ticket, "a ticket was created, by anyone")

    endpoint(createTicket, POST, "/tickets", "makes a ticket and announces it") {
        body(subject, Text)
        body(customer, Text)
        body(priority, Priority)
        answers(201, Ticket)
        answers(400, Problem)  // Problem is built in: { "error": "…" }
    }

    example("solving a new ticket") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        call(solveTicket, id = createTicket.body.id)  // a value from an earlier answer
        see(solveTicket.status, 200)
    }
}
```

```intent-excerpt
app(TicketsApi) {
    purpose("The support desk's tickets over HTTP.")
    language(3)
    implements(support.ticketsApi)

    endpoint(createTicket) {  // the signature comes from the contract
        if("@subject, trimmed, is blank") {
            answer("400 'Subject is required'")
        }
        step("…")
        answer("201 with the new ticket")
    }
}
```

Contracts cannot fail silently:

- **The checker** requires every contract endpoint to be implemented, no endpoint outside the
  contract, and every status a step answers to be declared (`CONTRACT` errors).
- **The compiler** types each handler by its answers: only the declared statuses and body types
  compile.
- **Every answer in every test** is checked against the contract at run time, including the
  shape of the body. The contract's examples run on every implementation.
- **The consumer** uses a typed client generated from the same contract version.
- **Events** are part of the contract: `event(ticketCreated, Ticket, "a ticket was created, by
  anyone")` says the service announces that something happened, with a payload. An endpoint's step says when:
  `step("publish @ticketCreated with the new ticket")`. The implementation may publish only declared
  events, and every payload is checked against its type in every test. A contract may have only
  events and no endpoints: a source that announces and is never called (its implementation
  publishes from `every` blocks). In examples,
  `see(ticketCreated.body.subject, "…")` checks what the latest call published, and
  `see(ticketCreated, absent)` checks that it published nothing of that kind. The server sends
  events to every open `GET /events` stream (Server-Sent Events, `{ "event": …, "body": … }`),
  after the layers let the stream through.
- **Versions are computed on publish:** a removed endpoint, param, answer or event, or a changed
  type or wire name, makes a new major version; a new endpoint or event a minor one. A sentence is
  kept with the published contract as what its reader is told, and is no part of that count: a
  changed sentence alone is a patch.

**Effects.** An endpoint that reaches outside the system (money, mail, another company's service)
says so, and says what takes it back:

```intent-excerpt
contract(pay.paymentsApi) {
    purpose("Taking payments and giving them back, over HTTP.")
    language(3)

    endpoint(charge, POST, "/charges", "takes a payment of that amount") {
        body(amount, Int)
        body(description, Text)
        answers(201, Charge)
        answers(400, Problem)
        effect(external)
        undoneBy(refund, id = "@charge.body.id")
    }

    endpoint(sendReceipt, POST, "/charges/{id}/receipt", "sends the receipt of a charge to an email address") {
        path(id, ref(Charge))
        body(email, Text)
        answers(204)
        effect(external)  // an email cannot be unsent
    }
}
```

- `effect(external)`: `external` is the only effect word. Without it an endpoint changes only the service's own
  data (a GET only reads). Retrying safely follows from the method, not from a declaration.
  `effect(external, of = amount)` also names the param that says how much the effect is (a number):
  a standing permission's amount limit reads it (§4i).
- `undoneBy(<endpoint>, <param> = "…")` names the endpoint that compensates. It is a new action,
  not a rollback (a refund, a cancellation), with its params bound to this call's params (`"@amount"`)
  or its answer (`"@charge.body.id"`). An `external` endpoint without `undoneBy` is a **point of no
  return**.
- The checker requires the undo endpoint to exist, to be bound completely, and not to have an undo
  of its own (`EFFECT`). In a screen's handler, a call that cannot be undone should come after the
  calls that can (`PIVOT`): what can still fail goes first.
- The effects a handler can cause are not written; they follow from the endpoints it calls, and
  the source map lists them per handler (`effects`).
- **Effectively once.** A service recognises a repeated request: a request with a non-safe method
  and an `idempotency-key` header that it answered before gets the same answer again (with
  `idempotent-replayed: true`), and the endpoint does not run twice. The same key with a different
  request is refused (422); an `effect(external)` endpoint refuses a request without a key (400).
  Keys are kept per caller for 24 hours, with the stored state. A caller without a key layer's
  caller (anonymous) shares one space with every other anonymous caller, so an anonymous key is
  kept only when it cannot be guessed: 32 or more hex digits (128 random bits); a shorter one is no
  key (an `effect(external)` endpoint refuses it, 400). Screens send a key with every call (the same
  for every attempt; 128 random bits). "Exactly once" is not promised: no system can over a network; this
  is delivered at least once, and recognised when repeated.
- A screen takes an effect back with `step("undo @alias.endpoint")` (§4i); agreement before an external
  call is `through(std.actions)` (§4i).

## 4i. Calling an API from a screen

A screen that talks to a service names the service's contract and calls its endpoints. The
answers come back as events:

```intent-excerpt
uses(support.ticketsApi, as = tickets)  // the contract; its types come with it

examplesWith {
    wire(tickets, "services/tickets-api.intent.dsl")  // the provider the examples run against
}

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
        step("clear @draft")
        step("clear @problem")
        step("call @tickets.listTickets")
    }
    else {
        step("set @problem to the error")
    }
}
```

- `uses(<contract>, as = <alias>)` makes the contract's endpoints callable as `<alias>.<endpoint>`.
  Its records and choices (and `Problem`) are available to the app.
- `uses(<contract>, as = <alias>, only = listOf(listNotes, noteCreated))` is the app's **manifest** for that api:
  the endpoints and events it may use. Calling, undoing through or handling anything else is an
  error (`UNDECLARED`), and a listed name the app never uses is a hint (`UNUSED`). Every build
  writes `manifest.json` (per api: its contract, endpoints and events; what the handlers use when
  there is no `only`), so a host can grant exactly that.
- `examplesWith { wire(<alias>, "<file>") }`, at the top of the app, says what the app's own examples
  run with: for each `uses` the examples reach, the module that answers it there. The file is a
  service's spec, from the project's root; the service `implements` the contract of that `uses`. One
  `wire` line for a `uses`, all in the one block. A `uses` without one is only declared: an example
  that calls or steers it is an error (`STEP`).
- `step("call @<alias>.<endpoint> with @a = … and @b = …")` in a handler sends a request. An optional
  argument that is not given is nothing (sent as `null`).
- `on(answer, <alias>.<endpoint>)` handles the answer. "its status" is the status; "its body" is
  the body, typed by the contract for that status. An answer the contract does not allow (the
  network is down, or the body has the wrong shape) is not any declared status: an `else`
  block covers it, and "the error" is the harness's message for it (a `Problem`'s message, too).
- A call is sent again, with the same idempotency key, when its answer is lost, or is a 5xx or
  a 429, up to three attempts in all; the app sees only the last answer. A call to an
  `effect(external)` endpoint that still has no answer may or may not have happened: its answer is
  **unknown** (`if("its status is unknown") { … }`), not a failure. Say what the screen shows then;
  don't offer to do it again as if it failed.
- `on(start)` runs once when the app starts, after its stored fields are back (§9.20): it sees what
  the app remembered.
- Where a service is hosted is not in the spec: it is the deployment's. In the browser, calls to
  `<alias>` go where the page says, `<meta name="intent-api" content="desk=https://desk.example/api">`
  (`content="https://…"` for every api), else to the page's own origin. Never where the page's
  address says: a link cannot send calls, and the keys a client layer adds, elsewhere.
- `on(event, <alias>.<event>)` handles an event of the contract, whoever caused it: this screen,
  or another client. "its body" is the payload. Events the screen does not handle are ignored.
  In the browser, the screen listens to the service's `/events` stream.

**Tests run against the real provider, not mocks.** The examples of the screen run against a
build of the app its `wire` line names (built first, and cached). A call is answered right
after the step that made it, before the next `see`; calls made in one step are answered in the
order they were made, and calls made by answers are answered in turn, until nothing is pending.
Every example starts with a fresh provider, so the screen's examples read the provider's seed
data (`see(rows, rows = 8)`). The events a call publishes reach the screen right after its
answer, in the order published, before the calls that answer made.

The provider lives in the example's time and chance. Its requests carry the example's clock (the
screen's `examplesStartAt`, or the provider's when the screen reads no clock), `wait` moves it
and runs the provider's recurring work that falls in the wait, and its draws are the example's: a
value only the provider draws is steered from the screen's example like the screen's own
(`steerRandom(BookingCode, "M8TX3Q")`, then `see(code, "M8TX3Q", row = 3)`), and one nothing steers comes
from the example's seed, the same in every build. A type that both the screen and its provider draw
cannot be steered from the screen (`STEP`): give one of them its own type.

**Other clients.** In a screen's example, `call(tickets.createTicket, subject = "…", …)` is
another client calling the provider: the screen does not see the answer, only the events it
publishes (the ones its own caller may hear, when the provider has an `access` block).
`call(desk.solveTicket, as("Lin"), id = 4)` is another client acting as Lin, with Lin's key in the
provider (§4f). That is how an example proves that the screen follows changes made elsewhere:

```intent-excerpt
example("another agent adds a ticket") {
    call(tickets.createTicket, subject = "Coffee machine broken", customer = "Iris", priority = Low)
    see(rows, rows = 9)
    see(subject, "Coffee machine broken", row = 1)
}
```

Random sessions mix in the other-client calls the examples make (with whole numbers varied), so
two builds that handle someone else's change differently count as different apps.

The checker reports a call to an endpoint the contract does not have, and warns when a call's
answer is never handled.

**Taking an effect back.** `step("undo @alias.endpoint")` in a handler calls the endpoint the contract
names in `undoneBy`, with its arguments taken from the answer the original call got. The app keeps
that answer (for example `has(charge, Maybe(Charge), nothing)`); the step reads it and the harness builds the
compensating call, so an app never reassembles a refund itself. The undo's own answer is handled
like any other (`on(answer, pay.refund)`; without it the checker warns `NO_HANDLER`). It goes out
through the same effectively-once path with its own key, so a lost answer is sent again with the
same key and the provider replays instead of refunding twice.

```intent-excerpt
on(click, refund) {
    step("set @refunding to true")
    if("there is a @charge") {
        step("undo @pay.charge")
    }
}

on(answer, pay.refund) {
    step("set @refunding to false")
    if("its status is 200") {
        step("set @charge to nothing")
        step("set @message to \"Refunded: charge {its body's @id}\"")
    }
    else {
        step("set @message to 'Refund failed: {the error}'")
    }
}
```

## 4j. Layers: reusable parts of an HTTP service

CORS, API keys and safe headers are the same for every API and easy to get subtly wrong. They
are **layers**: specs of their own (`lib/std/http/`), compiled once, proven by their own
examples, and reused by every api that runs behind them.

```intent-excerpt
app(DeskApi) {
    purpose("The support desk's API for agents.")
    language(3)

    profile(api)

    contract {
        endpoint(solveTicket, POST, "/tickets/{id}/solve", "marks a ticket as solved") {
            path(id, ref(Ticket))
            answers(200, Ticket)
            answers(404, Problem)
        }
    }

    behind(secure, std.http.secure)  // safe headers on every answer
    behind(cors, std.http.cors) {  // which web pages may call
        set(origins, "https://desk.example")
        set(headers, "content-type", "x-api-key")
    }
    behind(auth, std.http.apiKey) {  // who calls; provides `caller`
        set(keys) {
            columns(secret, owner)
            row("k-ann-7f3a", "Ann")
        }
    }

    access {  // what each caller may do (§4f)
        rule("anyone, without a key, may call @health")
        rule("any caller may call @solveTicket when that ticket's @assignee is the @caller: 'Only the assignee can solve this ticket'")
    }

    endpoint(solveTicket) {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        step("set that ticket's @status to @Solved")
        answer("200 with that ticket")
    }
}
```

- `behind(<name>, <layer>)` binds the layer's params with `set` in its block: one value
  (`set(maxAge, 60)`), several values (a list), rows (`set(keys) { columns(…) row(…) }`), or a
  state field of the app (`set(keys, apiKeys)`): the
  layer then reads it on every request, so endpoints can change it (sign-up adds a key). The
  layer's records (`ApiKey`) are the app's too. Params with a default may be left out.
- Layers run in the order of the `behind` lines: the first sees every request first and every
  answer last. A layer that answers (a refused key, a preflight) stops the request: later layers
  and the app are not reached, and the answer goes back out through the layers before it. So put
  `secure` first (every answer gets its headers) and `cors` before `auth` (a page can read a 401).
- A layer can **provide** values to every endpoint: `std.http.apiKey` provides `caller`, the
  owner of the key. Endpoint steps use it by name ("the caller").
- A layer's answers are not the app's: the contract of an endpoint (§4h) covers what the app
  answers, not a 401 from `auth`.
- In an api with an `access` block (§4f), what needs no key is said once, as `rule("anyone, without
  a key, may call …")` in the block: the harness binds the key layer's `public` from those rules (binding `public` by
  hand there is an `ACCESS` error), and the key layer checks a key wherever one is sent.

Available layers:

| Layer | Params (default) | What it answers itself |
|---|---|---|
| `std.http.secure` | none | nothing: it sets x-content-type-options, x-frame-options, referrer-policy, cache-control and content-security-policy on every answer |
| `std.http.cors` | `origins` (`listOf()`: any origin), `headers` (`"content-type"`), `maxAge` (`600` seconds) | a preflight: `204` with the allow headers; a page from another origin: `403 {"error": "Origin not allowed"}` |
| `std.http.apiKey` | `keys` (a `List(ApiKey)`: `secret`, `owner`), `keyHeader` (`"x-api-key"`), `public` (`listOf()`) | no key, or a blank one: `401 {"error": "Missing API key"}`; a key it does not know: `401 {"error": "Unknown API key"}`; both with header `www-authenticate: ApiKey` |
| `std.http.sendKey` (a client's layer) | `key`, `keyHeader` (`"x-api-key"`) | nothing: it adds the key to every call and to the event stream |

`std.http.apiKey` provides `caller` (the key's owner), compares secrets in constant time, and says
how a test acts as a caller. A `public` entry is a path (`"/health"`), every path under a prefix
(`"/bundles/*"`), or either for one method only (`"GET /bundles/*"`, `"POST /signup"`). A screen shows
a refusal's message with `the error` (`"Unknown API key"`), so an example can check it.

**Writing a layer** (`layer(std.http.cors) { … }`). Its ports stand in a `contract` block, after
`purpose`, `language`, the imports and the records the ports need: what an app sets, and what the layer
hands to every endpoint, each with its type and a sentence that says what it means. It is all the app
that runs behind the layer gets to read.

```intent-excerpt
layer(std.http.apiKey) {
    purpose("Who is calling: every request carries a key, and the key says whose it is.")
    language(3)

    record(ApiKey) {
        has(secret, Text)
        has(owner, Text)
    }

    contract {
        param(keys, List(ApiKey), "the keys that may call, and who each belongs to")
        param(keyHeader, Text, "the header that carries the key", default = "x-api-key")
        provides(caller, Text, "the owner of the key")
    }

    beforeEveryRequest {
        step("…")
    }
}
```

A `param` or a `provides` outside the block, or one without its sentence, is a `SYNTAX` error that shows
the line to write. After the block: `beforeEveryRequest { … }` (steps that may `answer("…")`,
which stops the request, or pass it on) and
`afterEveryAnswer { … }` (steps that change the answer on its way out, usually its headers; this
runs for every answer, including the harness's 404 and 400). Examples send raw requests
(`request(OPTIONS, "/tickets", header(origin, "https://desk.example"))`, with `header(name, value)`,
`query(name, value)` and `body(name, value)` after the path) and
check the answer with `see(status, 204)`, `see(header.vary, "origin")`, `see(body.error, "…")`;
a header that must not be there is ``see(header.`x-api-key`, absent)``.
They run the layer around a stub app that answers `200 { "reached": true, … }` with what the
layer provided (`see(body.caller, "Sam")`). `examplesWith { set(…) }` binds the params the examples use;
`given(key, "")` changes one from that step on. A layer that provides `caller` says how a test acts
as a caller (`call(x, as("Ann"))`, §4f), in one typed line the harness reads: `actsAs(header =
keyHeader, secret = secret, in = keys, owner = owner)`: the test sends the header named by the param
`keyHeader`, with the `secret` of the key in `keys` whose `owner` is the caller.

**A client's layer** wraps the calls a screen makes instead of a service: it has only
`beforeEveryCall { … }`, which changes each call as it leaves (usually: adds a header). It also
runs for the screen's event stream. `std.http.sendKey` sends the user's key in `x-api-key`,
the client side of `std.http.apiKey`. Its examples send `request(…)` and see the call as it
leaves: ``see(header.`x-api-key`, "…")``, `see(body.path, "/tickets/mine")`.

```intent-excerpt
uses(support.deskApi, as = desk) {
    through(std.http.sendKey) {
        set(key, apiKey)  // bound to the screen's state: the key the user typed
    }
}

examplesWith {
    wire(desk, "services/desk-api.intent.dsl")
}
```

A client layer's params bind to the screen's **state** (a name) or to literals. The harness
gives each call the values of the state after the step that made the call, and reopens the
event stream when they change, so signing in is just setting `apiKey`. In tests, events reach
the screen only if its event stream would pass the provider's layers: a screen that is not
signed in gets none, as in the browser.

**Agreement before an external call.** `through(std.actions)` gates the calls a screen makes: an
endpoint the contract marks `effect(external)` goes out only when a standing permission covers it
(`agree`, a list of `Permission` records in the screen's state), and none goes out while the
emergency stop is on (`stop`). A `Permission` says the endpoint, how many calls it lets through
(`count`) per `per` minutes (nothing: ever), the most each call may amount to (`upTo`, read from the
param the contract names in `effect(external, of = amount)`; nothing: no limit) and who granted it
(`approver`). Each permission counts the calls it let through, so two one-time grants are two calls.
With `fourEyes` on, a permission the requester (`requester`) granted themselves does not count.

A call no permission covers is **held for approval**: it does not reach the service yet, and its
answer handler hears `its status is held` at once, so the screen can show that it waits. Adding a
permission that covers it sends it, with its original key, and its real answer follows. Adding the
endpoint to `rejected` drops the calls held for it at that moment, and each one's handler hears
`its status is rejected`; a later call is held again (a person rejects one payment, not every
payment to come). Only such a call is held or rejected: `its status is held` (or `rejected`) in the
answer handler of an endpoint that is not `effect(external)`, or of an api not used
`through(std.actions)`, is an `EFFECT` error.

```intent-excerpt
on(answer, pay.charge) {
    if("its status is held") {
        step("set @message to 'Waiting for approval'")
        stop
    }
    if("its status is rejected") {
        step("set @message to 'Payment rejected'")
    }
    elseIf("its status is 201") {
        step("set @message to 'Paid'")
    }
}
```

A call while stopped is answered at once with the reason (`{the error}`), so the screen can
show it. The held calls, what each permission let through and the rejections applied survive a
reload.

```intent-excerpt
uses(pay.paymentsApi, as = pay) {
    through(std.actions) {
        set(agree, permissions)  // List(Permission): endpoint, count, per, upTo, approver
        set(rejected, rejected)  // List(Text): each entry drops the calls held for that endpoint when it is added
        set(stop, stopped)  // Bool: the emergency stop
    }
}

examplesWith {
    wire(pay, "services/payments-api.intent.dsl")
}
```

The gate runs in the screen: it is a brake, not access control. It protects against the app's own
mistakes and an agent acting too fast (the host is trusted there, the agent is not), not against a
person, who controls the browser. Who may do what is the service's `access` block (§4f): an approval
that must hold against the user is a state change on the service by a second person, refused by a
forbid when it is the same person (`rule("no one may call @approveExpense when that expense's
@submitter is the @caller")`). A spec that needs both writes both.

**What every endpoint may answer.** A service behind layers answers things its endpoints do not
(a 401 from `std.http.apiKey`). The contract says so once, and every endpoint's answers include
it, so a screen gets the Problem's message instead of a failed call:

```
everyEndpoint {
    answers(401, Problem)
}
```

## 5. Events

```
on(click, add)            // button
on(click, remove)         // button inside a list: "that <item>" is the row's item
on(toggle, done)          // checkbox (in addition to the built-in flip)
on(type, draft)           // field (in addition to the built-in assignment)
on(choose, filter)        // select (in addition to the built-in assignment)
on(tick)                  // requires `clock(…)`
on(start)                 // once, when the app starts; stored fields are back by then (§9.20)
on(open, tickets)         // a screen is shown: what it loads and sets (§4a)
on(answer, tickets.listTickets)   // the answer to a call (§4i)
on(event, tickets.ticketCreated)  // an event of a call's api, whoever caused it (§4i)
```

Each `step("…")` in the block is one step, a sentence, applied in order. Refer to declared names
exactly. Choices are structure (`if("…") { }`, `elseIf("…") { }`, `else { }`, below); the steps
themselves are plain sentences.

Idioms the compiler reads the same way every time:

- **Choices are structure, not prose.** The conditions are sentences; which steps they guard,
  and where that ends, is language:

  ```intent-excerpt
  on(click, lend) {
      if("@chosen is empty") {
          stop
      }
      elseIf("@chosenCount is 3 or more") {
          step("call @toast.show with message = '{chosen} already has 3 books out'")
          stop
      }
      step("add a @Loan to @loans with …")
  }
  ```

  `elseIf` and `else` stand right after the block of the `if` (or `elseIf`) they belong to, each on
  a line of its own. Of an `if … elseIf … else` chain exactly one branch runs: the first whose
  condition holds (`else` when none does). Without an `else`, nothing runs when no condition holds.
  Steps after the chain run in any case, unless a branch ended with `stop` (a handler) or
  `answer("…")` (an endpoint, or a layer's `beforeEveryRequest`). A step after `stop` or `answer` in
  the same block never runs, and is an error. An endpoint must `answer` on every path.
- **Loops are structure, not prose.** Running steps once per row of a list is a `forEach` block:
  the row's name first, then `in =`, the list. `whose =` (optional) picks the rows, naming their
  fields alone as a lookup does; inside the block the loop's name is the row, and its fields are
  read with `'s` (`@notice's @expiresAt`):

  ```intent-excerpt
  every(1m) {
      forEach(notice, in = notices, whose = "@expiresAt is at or before @now") {
          step("remove @notice from @notices")
          step("publish @noticeExpired with @notice")
      }
  }
  ```

  A loop is a step of a handler, an endpoint or recurring work. Its list is a state list or a derived
  list, by its name, or a row's inner list, as a phrase (`forEach(step, in = "that chore's @steps") {
  step("set @step's @done to false") }`). The block runs once for each row the list had when the loop
  began, in the list's order; removing
  or adding rows inside the block does not change which rows it visits (§9.13), so the example above
  is well defined. A list that may be empty needs no guard: with no rows, the block runs no times.
  The row's name (`notice`, in sentences `@notice`) exists only inside its block, must not hide a
  name the app already has, and `in =` must be a list (the checker says so).
- A step written as prose control (`step("if …, … and stop")`, `step("otherwise …")`) is a hint
  (`UNSTRUCTURED`): write it as structure.
- **The row's item:** in a handler for a button (or checkbox, field or select) inside a list, "that
  <item>" (e.g. "that ticket") is the item of the clicked row. In an expression inside a row, "its"
  and "this <item>" refer to the row's item: `text(left, is = "its @capacity minus its number of sign-ups")`.
- **A row inside a row:** in a handler of an element in an inner row, two rows are there: the inner
  row by its record ("that item") and the row around it ("that task"); "its" is the inner one.
  An element of the outer row has no inner row (`NO_ROW` for "that item"). The inner list is the
  row's field: `add … to the end of that task's @items`, `remove that item from that task's @items`,
  `set that item's @done to …`, `clear that task's @newItem`.

  ```intent-excerpt
  on(click, addItem) {
      if("that task's @newItem, trimmed, is blank") {
          stop
      }
      step("add an @Item to the end of that task's @items with @id = the highest @id in that task's @items + 1, or 1 when there is none, @label = that task's @newItem, trimmed")
      step("clear that task's @newItem")
  }

  on(click, removeItem) {
      step("remove that item from that task's @items")
  }
  ```

  An inner key is unique only within its row, so a selection of an inner row keeps both keys
  (`chosenOrder` and `chosenLine`), and a handler finds the row in two steps: `if("there is no order
  in @orders whose @id is @chosenOrder") { stop }`, then `if("there is no line in that order's @lines
  whose @id is @chosenLine") { stop }`, then `step("increase the @qty of that line by 1")`.
- **Adding a record:** `step("add a @Ticket to the end of @tickets with @subject = @draft, trimmed,
  and @status @Open")`. **New ids** come from a counter in state that only goes up, so a key is never
  handed out twice: `stored(nextId, Int, 1)` (the first free id after the seeded rows), then `@id =
  @nextId` and `step("increase @nextId by 1")`. `the highest @id in @tickets + 1` gives a removed row's id
  to the next new row, so an undo that puts the row back, a reference to it, or a client that kept
  its id finds another row (`REUSED_KEY`); use it only where rows are never removed.
- **Which row a phrase names.** After a lookup (`the ticket whose @id is @chosen`, `if("there is no
  ticket whose …") { stop }`, `if("there is a booking in @active whose @slot is @id") { … }`), "the ticket"
  and "that ticket" name the row it found; after `add a
  @Ticket …`, "the new ticket" names the row just added; in the handler of an element in a row,
  "that ticket" is the clicked row; in an endpoint with a `ref(Ticket)` param, "that ticket" is the
  row the request names (§4f). A phrase with no such row before it is `NO_ROW`.
- **What several handlers share is a private operation, written once.** `operation(name) { … }` at
  the top of an app (a screen, a job or a service) holds the statements of a handler (`step`, `if`,
  `elseIf`, `else`, `forEach`). The app's handlers, endpoints, recurring work and other operations ask
  for it in a step of its own, `step("call @nextPhase")`, and its steps are put in the place of that
  step: every build reads them there, word for word, so two handlers that call it do the same thing.

  ```intent-excerpt
  on(tick) {
      step("decrease @remaining by 1")
      if("@remaining is now 0") {
          step("call @nextPhase")
      }
  }

  on(click, skip) {
      step("call @nextPhase")
  }

  operation(nextPhase) {
      if("@phase is @Work") {
          step("increase @completed by 1")
          step("set @phase to @ShortBreak")
      }
      else {
          step("set @phase to @Work")
      }
  }
  ```

  What a caller gives is what the steps name as "the given @name": with `step("increase @total by the
  given @amount")` in `operation(add)`, a call reads `step("call @add with amount = 5")`, and gives every
  such name a value (`BAD_BINDING` when one is missing, `UNKNOWN_NAME` for one the steps do not name).
  The operation has only its name: no sentence, no `param` lines and nothing it gives back. It is
  private to the app: no example calls it, nothing outside the app sees it, and a component of the app
  cannot call it (`SEALED`). Operations that call each other in a circle are a `CYCLE` error; one that
  nothing calls is in no build (`UNUSED`, a warning).
- **Messages in handlers** refer to the clicked row's fields by name: `step("call @toast.show with
  message = 'Cancelled {guest} at {time}'")` inside `on(click, cancel)` of a row.
- **Named intermediate values:** give a value a name in `derive` and use that name (for
  example `let(quantity, "@amount read as a whole number")`), instead of repeating the phrase.

## 6. Examples

An example (`example("name") { … }`) starts from the initial state and runs steps in order. Steps
(closed set):

```
type("Milk", into = draft)
type("Bread", into = title, row = 1)     // a field inside a list row: it edits that row's item (§9.7)
click(add)
click(remove, row = 2)                   // or: click(remove, row = 2, of = visible)
toggle(done, row = 1)                    // or: toggle(done, row = 1, of = visible)
choose(Done, in = filter)
choose(Done, in = status, row = 1)       // a select inside a list row: sets that row's item; or: …, row = 1, of = tasks
choose("Ann", in = payer)                // a select with `from =`: options are texts
press(Escape)                            // or: press(Escape, in = ask) (§4c)
open("/tickets/3")                       // arrive by address; goBack presses the back button (§4a)
goBack
wait(3s)                                 // = 3 ticks with `clock(1s)`; without a tick: the clock moves on (§3b)
tick                                     // one tick
tick(5)                                  // 5 ticks
see(count, "2")                          // text/field value; numbers and choice values are allowed: see(count, 2), see(status, Open)
see(title, "Milk", row = 1)              // or: see(title, "Milk", row = 1, of = visible)
click(remove, row = "Milk")              // the first row showing that exact text
see(visible, rows = 2)
see(add, disabled)                       // also: enabled, hidden, shown, checked, unchecked
see(level, tone = danger)                // the tone an element has; tone = none: it has no tone (§4c)
see(screen, ticket)                      // where the app is; also: see(path, "/tickets/3") (§4a)
snapshot("dialog open")                  // a visual checkpoint: every build must look the same here
restart                                  // the app starts again: `stored` fields keep their values, the rest starts from its default (§3)
size(Standard)                           // the host shows the app at another size (§3b)
call(createTicket, subject = "Printer")  // an api's example calls an endpoint with its params (§4f); a platform's, an operation (§4b)
steer(pay, loseAnswer)                   // the next call to the api `pay` is done, but its answer is lost (a screen's provider)
steer(pay, slow)                         // a retry arrives while the first attempt still runs: the same key, sent again
steer(pay, restartAfterEffect)           // the service restarts after the effect, its keys kept
steer(pay, expireKeys)                   // a late retry after the keys expired: the same key is treated as new
steerRandom(Die, 6, 6)                   // the next two Dies drawn are 6 and 6 (§3c)
steerRandom(shuffle, keeps)              // the next shuffle leaves the list as it is (or: steerRandom(shuffle, reverses))
steerRandom(pick, 3)                     // the next `a random one of` takes the third item
```

A layer's examples also have `request(…)` and `given(…)` (§4j). The examples in a component's
contract have `given(param, value)`, `call(operation, p = value)`, and `see` of a provided value or
an event (§4d).

In `see`, the element comes first, then what it shows; `row =`, `of =`, `rows =`, `tone =` and
`every =` are options. `see(x, hidden, row = 2)` checks an element inside a
row. A step acts only on what the screen offers: `click` a disabled button is refused (prove it with
`see(add, disabled)`, §4). A list hidden by `visibleWhen` counts as not on the screen: check it with
`see(list, hidden)`, not with a row count.

`see(x, <value>)` on a `Json` (an answer's or event's field, a job's state field) compares the
whole value as JSON, in any key order (`recordOf(…)`, `listOf(…)`); `nothing` is null.

Rows are counted from 1, in screen order: `row = 2` is the second row, `row = "Milk"` the first row
showing that exact text. `of = <list>` is needed only if the element name
exists in more than one list.

An api's examples (§4f) `call` its endpoints, as a caller (`call(solveTicket, as("Ann"), id = 4)`)
or anonymously (`call(solveTicket, id = 4)`); a header goes along as `header(name, value)` after the
endpoint, a param is `name = value`, and a value of an earlier answer is named bare (`id =
createTicket.body.id`). They read the answer (`see(solveTicket.status, 200)`,
`see(solveTicket.body.status, Solved)`) and the access audit (`see(audit, rows = 2)`,
``see(`audit[1]`.decision, "refused")``); `see(x, absent)` is for what must not be there (§4f).

`steerRandom(<Type>, <value>, …)` queues values for the next draws of that type, in the order
written, in the step that follows or later; a value that `not among` excludes is skipped, as a
drawn one would be (steer the taken value first, then a free one, to prove the collision path).
The values are checked against the type (`TYPE`), and the type must be drawn somewhere (`STEP`): in
the spec, or, for a screen, in the provider its examples run against (§4i). A
steered value still queued when the example ends fails it: the draw did not happen where the
example expected. Draws happen in the order the steps say. An example may carry an unsteered value
forward (`code = deposit.body.code`), but a `see` that compares one with a literal gets
`UNSTEERED`: that value changes when the spec's draws change (a seeded value was never drawn, and
needs no steering).

`steer(<api>, <fault>)`, with the fault `loseRequest`, `loseAnswer`, `duplicate`, `slow`,
`restartAfterEffect` or `expireKeys`, or `steer(<api>, fail, <n>)`,
makes the way to an api go wrong for its next attempts: the request never arrives; it is done but
the answer is lost; it arrives twice; a retry arrives while the first still runs (the service
answers 409 in progress, and the client sends the same key again); the service restarts after the
effect but keeps its keys, so the retry replays; the keys have expired, so a late retry is treated
as new and runs again; or the next `n` attempts answer 503. The screen's calls are sent again as in
the browser, so an example can prove what the screen shows after a lost answer, and that nothing
happened twice. Random sessions steer too.

`always` holds `see` checks that must be true after every action, in every session, not
only in the examples. A check on an element that is not on the screen is skipped. For
counting rows, `rows = atMost(N)` and `rows = atLeast(N)` are allowed too:

```intent-excerpt
always {
    see(doing, rows = atMost(3))
}
```

The harness checks `always` rules in examples, in its own exploration of each build, and in
the differential sessions. `see(x, rows = N)` (exactly N) works too.

Numbers and rows:

```intent-excerpt
always {
    see(lowCount, atLeast(0))  // the number an element shows
    see(qty, atLeast(1), every = cart)  // checked on each row
    see(confirmed, atMost(capacity), every = events)  // against another element of the same row
    see(status, "Open", every = shown)  // also: shown, hidden, …
}
```

The number is read from what the element shows ("10 left" → 10, "× 2" → 2, a progress bar's
value). Comparisons: `atLeast(…)`, `atMost(…)`, `above(…)`, `below(…)`, against a number or another
element. With `every = <list>` the check holds on every row of that list, and that other element is
in the same row; in a plain check it is
on the screen. These also work as example steps.

**Sentences over the data.** Anything that must always hold about the data, also what the
screen does not show, is a `rule("…")` in `always`:

```intent-excerpt
always {
    see(streak, atLeast(0), every = habits)
    rule("no two @dones have the same @habit and the same @day")
    rule("no @Done has a @day after @today")
}
```

The harness checks every such sentence after every step of every example and random session.
A separate compiler stage turns the sentences into checks, once per spec and apart from the
app's code, so an app cannot bend a check to its own reading; every build of the spec runs the
same checks. A check is only as right as its reading of the sentence, so the stage compiles a
second, independent reading (a probe) as well, and the driver compares the two on the app's real
data: where they disagree, the sentence is ambiguous and the build stops and says so instead of
trusting one reading. The app hands its data over (every state field, generated as `Data`). A
sentence that does not hold fails the build like any `always` check, with the steps that led there
and the data at that moment. `rules { … }` stays for guidance the compiler reads but nothing checks (how
something is done, what a word means); a rule that reads like an invariant gets an `UNCHECKED`
hint to move it to `always`.

**Change rules: before and after a step.** Some promises are about what a step may do, not about
one moment: an approved expense never changes, a balance only moves with deposits and
withdrawals, an id is never reused. A `rule("…")` in `always` that uses one of these forms is
a change rule. The named forms need no judgement; the harness checks them itself:

| Form | Means |
|---|---|
| `<subject> never changes` | after every step, the subject is what it was before |
| `<subject> never goes down` / `never goes up` | a number or a moment: after ≥ before / after ≤ before |
| `<subject> only changes from @A to @B [or @C][, from @D to @E …]` | a choice (or yes/no) field: every change is one of the listed pairs; a value with no `from` never changes once reached (`nothing` is a value too, for a `Maybe(T)`) |
| `<rows> is never removed` | every such row that was there before the step is still there |

The subject is a state field (`@currency`, `@settings's @version`), a field of every row of a
record (`a @Ticket's @id`), or the rows of a record (`an @Expense`, narrowed with a condition on
one row: `an @Expense whose @status was @Approved`). A record's rows are read in its home list,
the one state list of that record, as a `ref` is followed; with several, name it: `an @Expense in
@archive never changes`. Rows are matched by their key before and after, so the record needs one.
`never changes` on rows means each row is still there with every field equal (removing it changes
it); on a field (`a @Ticket's @subject never changes`) it compares only rows that are there before
and after. `whose … was …` picks the rows by the state before the step, `whose … is …` by the
state after.

```intent-excerpt
always {
    rule("no two @expenses have the same @id")
    rule("an @Expense whose @status was @Approved never changes")
    rule("an @Expense's @status only changes from @Pending to @Approved or @Rejected")
    rule("every @status in the new @expenses is @Pending")
    rule("an @Expense is never removed")
    rule("@nextId never goes down")
}
```

For what the named forms cannot say, a sentence may read the state before the step: `@x before`
is `@x`'s value before it (of `@x`'s type; for a field of a row that was not there before, it is
nothing, and the sentence says what then); `was` is `is` in the state before (`@phase was
@Done`); `the new @xs` are the rows of `@xs` whose key was not there before, `the removed @xs`
the rows that were there and are not now, both in list order (a list of plain values compares as
a multiset). A reference without `before` is its value after the step; there is no other word for
it. These sentences are compiled like the one-moment ones, with the second reading:

```intent-excerpt
always {
    rule("@balance is @balance before plus the sum of @amount over the new @deposits minus the sum of @amount over the new @withdrawals")
}
```

A change rule is about one update, so it is checked on every event the app handles: a click, each
answer and event that arrives, each tick and each run of recurring work, each request to an api,
each `on(open, …)`. A step that changes nothing passes every change rule (stuttering), and a restart
is not a step (stored state comes back as it was). The forms read two states, so they belong in
`always` only: a handler, a derived value or the screen reads one state (`CHANGE`); a handler that
needs the old value names it first (`step("set @previous to @x")`). A broken change rule fails the build
like any `always` rule, with the event that broke it, the rows that changed, and the session,
shortened, as an example to paste into the spec. Components and bundles may have change rules;
they are renamed with the component's names like its other sentences.

**Who wrote a rule.** `rules { … }` are the person's; `rules(by = ai) { … }` are rules an LLM added
while writing or refining the spec. The compiler reads both the same way; the difference is who may
change them: an LLM revises its own rules, and a person's only when the person asks. The source map
marks an LLM's rule (`"origin": "ai"`).

**A row inside a row** is named by one row per level, **innermost first** ("item 2 on task
1"): `row =` is the inner row and `inRow =` the row around it, each by position or by what the row
shows, each with an optional list (`of =` for the inner row, `inOf =` for the outer one):

```
toggle(done, row = 2, inRow = 1)                                   // item 2 of task 1
click(removeItem, row = "Milk", inRow = "Groceries")
see(label, "Bread", row = 3, of = items, inRow = 1, inOf = tasks)
type("Bread", into = newItem, row = 1)                             // a field of the outer row: one level
see(items, rows = 3, row = 1)                                      // the inner list of task 1
see(items, hidden, row = 2)
see(label, shown, every = items)                                   // every item of every task
```

A step names as many rows as the element is deep (`STEP` otherwise, with the rows it needs). A text
as the outer row (`inRow = "…"`) matches what the outer row's own elements show, not its inner
rows'. `see(…, every = items)` checks every inner row of every outer row.

## 7. Checks

The checker runs before any compile, and a spec with an error does not build. The compiler's own
checks decide whether a spec means one thing — syntax, references, types, relations, which row
"that ticket" is — and cannot be switched off. Quality rules (completeness, style, a team's policy)
are warnings unless a project makes them errors; they never change what a spec means. Each check
has a code (`NOTHING`, `NO_ROW`, `SPELLING`, …), named in this reference where it applies. A form
written with another word than the language's is a `SPELLING` warning, which names the language's word.

**Reserved names** are Intent's own words: `key`, `nothing`, `true`, `false`, `random` and the type
words (`Text`, `Int`, `Decimal`, `Bool`, `Date`, `DateTime`, `List`); in an api also `path`,
`query` and `body` for state and derived values, and `random` as an api's alias (it is what
`steerRandom` steers). Every other name is free: a name that is a keyword of a target language or a name
the harness generates (`type`, `in`, `class`, `when`, a record `Model`) is written differently in
generated code, and as itself on the screen, on the wire and in examples.

## 8. What the compiler produces

For every target the harness generates, deterministically from the spec:

- the domain types (records, choices),
- `Screen` — a typed record with one field per dynamic element (a value that may be absent when it
  has `visibleWhen`, a list of row records for lists),
- per reference, a lookup of the row it points at, in its home list (by the referring row, and by
  key): nothing when the row is gone. A chain through references uses them hop by hop, and the
  sentence's fallback once at the end,
- `Msg` — one variant per possible user action; an element in a row inside a row carries both
  keys, the outer row's and its own (`TasksItemsRemoveItemClicked outerKey key`),
- for a list inside a row, the key each row gets (`taskRowKey`, `itemRowKey`) and the update of one
  inner row found by the two keys (`updateTaskItems`, `removeFromTaskItems`), so the app module
  never writes the nested update,
- per place a sentence draws (§3c), a function in `Draws` (`roll1`, `deposit1`), made from the
  event's seed by the harness; `update` (an endpoint's handler, recurring work) gets the event's
  draws,
- rendering, the event wiring and the test driver.

The LLM writes only the app module: `Model`, `init`, `update : Msg → Model → Model`
and `view : Model → Screen`, using the standard helpers for formatting, parsing and rounding. A
build is accepted when it type-checks and passes every example.

An app that calls APIs (§4i) also gets a `Call` type (one variant per endpoint), an answer type
per endpoint (one variant per declared status, plus a failure) and one `…Answered` message per
endpoint. Its `init` and `update` return the calls to make next to the model. In the browser the
runtime sends them with `fetch` to the page's origin, or where the page's `intent-api` meta tags say
(§4i).

An api with an `access` block (§4f) also hands over its data (`data(model)`, every state field):
the harness reads the grants and the rows the rules are about from it, and decides every request
and every event itself, before the handler runs. The handler only ever sees requests the block
permits, and never checks who is calling.

## 9. Defaults when the spec is silent

These are part of the language. A compiler must apply them, and a spec only needs to say
something when it wants different behaviour.

1. **Text.** Comparisons are exact and case-sensitive. "Blank" means empty after trimming
   whitespace. Stored text is kept as typed, unless the spec says "trimmed".
2. **Numbers shown.** An `Int` is shown as plain digits (`-3`, `1200`). A `Decimal` is shown
   with exactly two decimals, rounding half away from zero.
3. **Parsing input.** A number typed into a field is read the same way on every target:
   surrounding spaces are ignored, and `,` and `.` are both accepted as the decimal separator.
   Anything else is "not a number".
4. **Lists.** They keep insertion order. New items go at the end. Removing keeps the order
   of the rest.
5. **Look.** Without `as =`, an element uses a plain default look that fits `design`. Without
   `design`, the app is neutral grey on white with an indigo brand. The look shows only what
   the spec names: no extra logos, icons, column headers, labels, helper texts or
   decorations unless a `look("…")` sentence asks for them. A field shows its label above it
   decorations unless a `look` sentence asks for them. A field shows its label above it
   (except `search`). Without a sidebar, the screen is one centered column. A section
   without `as =` stacks its elements vertically. Table columns size themselves unless a
   `look` sets widths. Layout follows the spec: elements
   appear in the order they are listed (top to bottom; left to right inside a `row`,
   `header`, `toolbar` or `footer`). Consecutive buttons in one section form a single action
   row, in spec order, aligned to the end. Inside a `sidebar`, elements stack from the top and
   a `footer` section is pinned to the bottom.
6. **Buttons.** Without `enabledWhen`, a button is always enabled. A disabled button cannot be
   clicked: in the browser a click on it does nothing, and an example may not click it (§4).
7. **Fields and selections.** Typing only changes the field's value unless an `on(type, …)` handler
   says more: the state field of a top-level field, or — for a field inside a list row — that
   item's field (the row's key names the item; in a row inside a row, the two keys name the inner
   item). Choosing a value in a select likewise changes the select's value: the state field of a
   top-level select, or that item's field for a select inside a list row. Nothing is cleared unless
   a sentence says "clear".
8. **Time and chance.** In tests both come from the harness (§3b, §3c).
9. **Durations** shown as time are `m:ss`, or `h:mm:ss` from one hour up. **Rounding words** have
   one meaning each: "rounded" rounds half away from zero, "rounded up" toward the larger value,
   "rounded down" toward the smaller one; money in whole cents rounds half away from zero. Builds
   never invent their own rounding or epsilon.
10. **Row keys.** Every row of a list carries a key that names the item it shows: the record's key
    (§3) when the record has one, else the item's place in the state list it came from. A button,
    field or select inside a row acts on the item with that key ("that ticket", §9.7), also when
    the list on screen is filtered or derived from a state list. A row that shows a value with no
    item in any state list (computed on the fly) cannot be edited: its fields and selects change
    nothing (§9.11). A row inside a row (a list inside a row) has the inner record's key, else its
    place in its row's list; that key is unique within its row only, so the inner row is named by
    the path of keys, its row's and its own. The keys of a list inside a row stay unique within
    each row, and the keys of the list around it stay unique: a step that makes two the same fails.
    Removing a row removes the rows inside it. The key itself is never shown and never appears in
    examples, which name rows by position (`row = 2`) or by what they show (`row = "Milk"`),
    one row per level (`row =`, and `inRow =` for the row around it).
11. **Impossible or ignored actions** leave the state unchanged.
12. **References and nothing.** Removing a row leaves the `ref` fields that held its key as they
    are: nothing cascades; following such a reference gives nothing (§3). Comparing with nothing is
    Kotlin's `==` (§2): `whose @ticket's @status is @Open` does not hold when the ticket is gone. Two
    rows of a list a reference points into never share a key: a step that makes them fails.
13. **Loops** visit the rows a list had when the loop began, in its order (§5).
14. **Change rules** are checked on every event the app handles, on the data before and after it;
    rows are matched by their key, and a row that was not there before has no value before it (§6).
15. **Access** (an api with an `access` block): what no rule permits is refused, and a forbid that
    holds wins; a condition that reads nothing is undecided: a permit does not hold and a forbid
    does, the one exception to item 12 (§4f). An api with a key layer needs an `access` block.
16. **Requests.** A request body is at most 1 MiB by default; a larger one is answered `413
    {"error": …}` and not read. An anonymous caller's idempotency key is kept only when it has 32 or
    more hex digits (§4h). An open event stream passes the layers again before every event.
17. **Examples read what is there.** `see(…, every = …)` in an example fails when the list is not on
    the screen (or not in the answer), or when a row lacks the element or field (in `always` those
    are skipped: the rule holds on every screen). A number on the screen is read as the harness
    writes numbers: a `.` for decimals and no thousands separator; `1,250` is read two ways and fails.
18. **Nothing on the wire.** A `Maybe(T)` is always written as `null`, never left out. On input,
    `null` and a missing key are both nothing. For a `T`, a missing key is `400 {"error": "<name> is
    required"}` and `null` is `400 {"error": "<name> must be <type>"}`.
19. **Order.** `sorted by` is a stable sort: rows equal on every key keep their list order. A key
    without a direction sorts lowest first (a number), earliest first (a day or a moment), A to Z (a
    text, character by character by the characters' codes: capitals before small letters, never by
    a locale), in its declared order (a choice), false before true. A field that may be nothing
    sorts its nothing last, in either direction. Every build sorts with the harness's sort, never one of its own.
20. **Starting.** Stored fields are restored before `on(start)` runs; `on(start)` sees what the app
    remembered, the first time (the defaults) and after every restart. Every other field starts from
    its default. An api has no `on(start)`: it starts from its defaults and what it stored.
21. **Maps.** A `Map(T)` is written on the wire as a JSON object with its keys in order (by their
    text, code point by code point), whatever order they were set in. Reading a key that is not
    there gives nothing.
22. **Json.** A `Json` is written on the wire, in stored data and in a job's state as it arrived,
    with every object's keys in order (by their text, code point by code point) at every depth, so
    every build writes the same bytes; nothing else changes (a number as read, `null` kept). Two
    `Json` values are the same when that text is the same. A missing `Json` is required (§9.18);
    `null` is a value. A `Json` cannot be drawn.
23. **Components.** An event of a component that its user has no handler for is dropped: nothing
    happens, and nothing waits for a handler. An operation changes only what its steps say; it
    publishes nothing unless a step says so. A type parameter that no `set` tells (the value's type is
    not written down) stays open where the component's body does not need it; where it does (the rows
    of a list, the type of its state or of a typed derived value) the `use` is a `BAD_BINDING` error.
    An operation the contract does not list takes the params its steps name ("the given @title").

## 10. The schema and the keywords

One schema is the whole grammar: for each keyword, the keywords its block may hold, which of them
must be there, which may stand only once, and the kind of its values. It is a dsl-lang schema, a
project's `.dsl/intent.json`: an editor with dsl-lang support completes and checks a spec against it
as it is typed, and the compiler checks a spec against the same schema before it reads one word. A
statement the schema does not allow is a `SYNTAX` error that names the keyword and what may stand
there. What the schema cannot say (the options a keyword takes, the order of `purpose` and
`language`, what a sentence may say) the compiler checks, on the line.

Every keyword, with an example and the section that says what it means in full:

### A spec and its header

| keyword | as in | what it is |
|---|---|---|
| `app` | `app(Name) { … }` | An app: its data, its screens or endpoints, what happens, and the examples that prove it. |
| `bundle` | `bundle(area.name) { … }` | A library: records, choices, types, components and a design that other specs import. |
| `contract` | `contract(area.name) { … } or contract(area.name, of = T) { … } as a spec of its own, or, as a block, contract { … }: in a component param(…) provides(…) operation(…) event(…) screen { … } always { … } example("…") { … }, at the top of a service event(…) endpoint(name, METHOD, "/path", "…") { … }, in a layer param(…) provides(…)` | A spec of its own, of one kind. The contract of a service: what goes over the wire of an api, never how (types, endpoint signatures with their answers, events and examples). The contract of a component: what a `contract` block of a component holds (its ports, the elements examples may drive, its `always` checks and its examples), with the records and choices they need, so that a component of any library can name it with `implements(area.name)`. As a block it says what the module's user gets to read, each port with its sentence. In a component: its ports and the elements examples may drive (nothing outside the component reaches past them), and the `always` checks and examples that prove it, which name only those. At the top of a service: its events and the signatures of its endpoints (the steps stand in `endpoint(name) { … }` after it). In a layer: its params and what it provides. |
| `layer` | `layer(area.name) { … }` | What wraps every request of an api, or every call of a client. |
| `platform` | `platform(area.name) { … }` | A contract the installation implements in reviewed code: its operations, the records they take and give, and examples. |
| `purpose` | `purpose("What it is for.")` | What the spec is for, in a sentence. Comes first in the block. |
| `language` | `language(3)` | The language the spec is written in: 3, the one language this compiler reads. |
| `profile` | `profile(api)` | The vocabulary of the app: `ui` (the default), `api` or `job`. |
| `import` | `import(std.list) or import(std.list.Pager, as = TicketPager)` | A bundle, or one name of it. |
| `extends` | `extends(support.helpdesk)` | The published app this spec refines. |
| `implements` | `implements(support.ticketsApi) in an app, or implements(std.pager) as the first line of a component` | The contract this module implements: a contract that stands in a file of its own. In an api, the contract of a service. In a behaviour component, the contract of a component: the line takes the place of the `contract` block. |
| `uses` | `uses(support.ticketsApi, as = tickets, only = listOf(listTickets, ticketCreated)) { … }` | A contract this app calls, and the name it calls it by. |
| `through` | `through(std.http.sendKey) { set(key, apiKey) }` | The client's layer every call goes through. |

### An api: endpoints, events, access

| keyword | as in | what it is |
|---|---|---|
| `behind` | `behind(cors, std.http.cors) { set(origins, "https://desk.example") }` | A layer this api runs behind, by the name the spec gives it. |
| `set` | `set(name, value) or set(name) { … } with its rows` | The value of a param: one value or more, a state field, or the rows of a list. |
| `sizes` | `sizes(Compact, Standard)` | The sizes a host shows the screen at, the default first. |
| `examplesStartAt` | `examplesStartAt("2026-01-05 09:00")` | The clock at the start of every example. |
| `clock` | `clock(1s)` | How often the app's clock ticks. |
| `every` | `every(15m) { step("…") }` | Recurring work of an api. |
| `everyEndpoint` | `everyEndpoint { answers(401, Problem) }` | What any endpoint may answer. |
| `event` | `event(ticketCreated, Ticket, "a ticket was created, by anyone")` | Something an api or a component announces, what it carries, and its sentence: what happened, as the one who hears it reads it. |
| `endpoint` | `endpoint(createTicket, POST, "/tickets", "makes a ticket and announces it") { … } in a contract, and endpoint(createTicket) { … } with its steps` | An endpoint. In a contract: its method, its path, its sentence (what it does, as the one who calls it reads it), its params and its answers. In the app, by its name alone: what happens. |
| `path` | `path(id, Int)` | A param in the path of an endpoint or a screen. |
| `query` | `query(status, Status)` | A param in the query of an endpoint. |
| `body` | `body(subject, Text)` | A param in the body of an endpoint. |
| `answers` | `answers(201, Ticket)` | A status the endpoint may answer, and the type of its body. |
| `returns` | `returns(List(Ticket))` | What the endpoint gives when all goes well. In a platform's operation: the operation is done at once and gives a value of this type. |
| `effect` | `effect(external) or effect(external, of = amount)` | The endpoint reaches outside the system: money, mail, another company's service. |
| `undoneBy` | `undoneBy(refund, payment = "@charge.body.id")` | The endpoint that takes this one's effect back. |
| `access` | `access { rule("an @Agent may call @myTickets") }` | Who may call which endpoint and hear which event. |
| `roles` | `roles(grants)` | The state list that holds who has which role. |
| `rule` | `rule("no two @tickets have the same @id")` | A sentence that always holds: over the data in `always`, for the reader in `rules`, of who may do what in `access`. |

### Data

| keyword | as in | what it is |
|---|---|---|
| `refined` | `refined(Email, Text, matching = "^.+@.+$")` | A base type with a rule: `matching`, `minLength`/`maxLength`, `count` with `alphabet` or `chars`, `min`/`max`. |
| `record` | `record(Ticket) { … }` | A record and its fields. |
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
| `component` | `component(StatCard, "A small label above a large number.", as = card), component(Pager) { contract { … } … } or component(Pager) { implements(std.pager) … }` | A look for elements (`as = StatCard`), or with a contract and blocks a piece of behaviour an app uses. Its contract is its `contract` block, or the contract of another file that `implements` names. |
| `param` | `param(size, Int, "how many rows a page has", default = 5)` | A value the user gives: of a component or of a layer (in its `contract` block, with its type and its sentence), or of an operation (its name and its type). |
| `operation` | `operation(goTo, "shows that page") { param(page, Int) } in a contract, operation(goTo) { step("set @page to the given @page") } in the body, at the top of an app operation(nextPhase) { … }, or in a platform operation(sha256, "the hash of the text, as 64 hex digits") { param(text, Text) returns(Text) }` | Something the user asks a component to do, at a moment. The contract says its name, its sentence and its params; the body says what it does. One the contract does not list is the component's own. At the top of an app: a private operation, steps that its handlers, endpoints and other operations call and that nothing outside the app sees. In a platform: something it does at once, with its sentence, its params and the type it returns; a sentence names it to use the value. |
| `examplesWith` | `examplesWith { set(size, 2) } or, in an app, examplesWith { wire(tickets, "services/tickets-api.intent.dsl") }` | What the examples run with besides what they give. In an app: the module that answers each `uses`. In a layer or a component: a param's value for the examples that give none, and for a component also sample records and choices, the state of its host and its slots. |
| `wire` | `wire(tickets, "services/tickets-api.intent.dsl")` | In an app's `examplesWith`: the module that answers that `uses` in the app's own examples, by the name the `uses` gives it and the module's file. |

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
| `always` | `always { see(shown, rows = atMost(5)) }` | What holds after every step: checks of the screen, and sentences over the data. |
| `rules` | `rules { rule("…") }` | What the reader has to know. `rules(by = ai)` are an LLM's. |

### Layers

| keyword | as in | what it is |
|---|---|---|
| `beforeEveryRequest` | `beforeEveryRequest { … }` | What a layer does before the api sees a request. |
| `afterEveryAnswer` | `afterEveryAnswer { … }` | What a layer does to every answer. |
| `beforeEveryCall` | `beforeEveryCall { … }` | What a client's layer does to every call that goes out. |
| `provides` | `provides(visible, List(T), "the items on the page that is shown") or, in a layer, provides(caller, Text, "the owner of the key")` | A port in a `contract` block, with its type and its sentence: a value the user of a component can read at any time, or a value a layer hands to the api behind it. |
| `actsAs` | `actsAs(header = keyHeader, secret = secret, in = keys, owner = owner)` | How a test acts as a caller: the header it sends, and the key that is theirs. |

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
| `call` | `call(createTicket, subject = "Printer", priority = Urgent), call(solveTicket, as("Ann"), id = 4) or, in a component's contract, call(goTo, page = 1)` | A call of an endpoint (or a platform's operation, or in a component's contract an operation) with its params. |
| `given` | `given(key, "") or, in a component's contract, given(items, listOf(1, 2, 3))` | In a layer's example: a param's value from here on. In a component's contract example: the param's value in this example, before its first other step. |
| `request` | `request(OPTIONS, "/tickets", header(origin, "https://desk.example"))` | A raw request. |
| `steer` | `steer(tickets, loseAnswer) or steer(tickets, fail, 2)` | Makes an api misbehave: loseRequest, loseAnswer, duplicate, slow, restartAfterEffect, expireKeys, fail. |
| `steerRandom` | `steerRandom(PickupCode, "123456"), steerRandom(shuffle, keeps) or steerRandom(pick, 2)` | The next draws: a type's values, a shuffle's order, a pick. |
