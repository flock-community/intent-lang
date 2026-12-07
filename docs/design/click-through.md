# Design: click through names in dsl-lang

Status: proposal. It asks dsl-lang for four additions to its schema format. Intent would be the first DSL to use them.

## The story

> As someone who writes specs, I click a name and land where it was declared, in this file or in a bundle
> another file imports. I can ask where a name is used and rename it everywhere. A name that points nowhere
> is underlined as I type.

Today the dsl-lang language server checks keywords and where they stand, completes them, and gives an outline.
It cannot do the story above. The parser knows no names, and a schema says only which keywords exist and
where they go. In this spec

```
import(std.list)
import(support.tickets)

state {
    has(tickets, List(Ticket))
}
screen {
    use(pager, Pager) { set(items, sorted) }
}
```

nothing leads from `Ticket` to `record(Ticket)` in `lib/support/tickets.intent.dsl`, or from `Pager` to
`component(Pager)` in `lib/std/list.intent.dsl`. `import(std.list)` doesn't lead to the file either.

## The principle

dsl-lang stays ignorant of what any DSL means. The schema already says *what may stand where*. It can also say
*which argument names something, and which refers to a name*. That's data, like `block` and `single`. The server
does the rest the same way for every DSL: it indexes declarations, resolves references and answers the editor.
Types, sentences and semantics stay with each DSL's own compiler.

## Four additions to the schema

All four are optional. A schema without them works as it does now.

### 1. `declares`: this argument introduces a name

```json
"record":    { "arguments": [{ "type": "any", "declares": "type" }], "block": ["key", "has"] },
"choice":    { "arguments": [{ "type": "any", "declares": "type" }, { "type": "any", "declares": "value", "rest": true }] },
"has":       { "arguments": [{ "type": "any", "declares": "field" }, { "type": "any", "refers": "type" }, "any"] },
"component": { "arguments": [{ "type": "any", "declares": "component" }, "string"] },
"button":    { "arguments": [{ "type": "any", "declares": "element" }, "string"] }
```

An argument may now be an object instead of a kind. `type` is the kind it had before. `declares` names a
*kind of name*. The DSL picks the kinds; to dsl-lang they are just labels. `rest: true` applies the entry to
this argument and every argument after it, so all the values of `choice(Status, Open, Pending, Solved)` are
covered. For a choice value written as a call, as in `Newest("Newest first")`, the name is the call's
function name.

### 2. `refers`: this argument uses a name

```json
"use":   { "arguments": [{ "type": "any", "declares": "instance" }, { "type": "any", "refers": "component" }] },
"click": { "arguments": [{ "type": "any", "refers": "element" }], "named": { "in": { "refers": "element" } } },
"list":  { "arguments": [{ "type": "any", "declares": "element" }], "named": { "of": { "refers": "type" } } },
"see":   { "arguments": [{ "type": "any", "refers": ["element", "field", "derived"] }, "any"] }
```

- `refers` takes one kind or a list of kinds.
- `named` does the same for named arguments (`of = Item`).
- Inside a value, the server looks at every bare name: `List(Ticket)` and `Maybe(Ticket)` refer to `Ticket`,
  and the function names `List` and `Maybe` are skipped unless something declares them.
- A qualified value such as `std.list.Pager` or `pager.next` is resolved one segment at a time. Each segment
  can be clicked.

### 3. `scope`: where a name can be seen

```json
"app":       { "scope": "file" },
"component": { "scope": "block" }
```

A name is visible in the block of the nearest enclosing keyword that has `scope`, and in every block nested
inside it. Without a `scope` anywhere, it is visible in the whole file. A name declared in the root's block
is *exported*: other files can see it through an import. The `component` scope keeps a component's
`has(page, Int, 1)` from clashing with an app's `page`.

### 4. `module` and `imports`: links between files

```json
"bundle": { "arguments": [{ "type": "any", "module": true }] },
"import": { "arguments": [{ "type": "any", "imports": true }], "named": { "as": { "declares": "alias" } } }
```

- `module: true` says the argument is the file's name for other files. The server indexes every file of the
  workspace that uses the same schema, so `bundle(std.list)` becomes module `std.list` wherever the file is.
  It needs no path templates. Folder conventions such as `lib/std/list` are left to each DSL.
- `imports: true` makes the module's exported names visible in this file. A longer name selects one of them:
  `import(std.list.Pager)` takes the longest prefix that is a module and finds `Pager` in it. `as = TicketPager`
  declares the local name.
- The same marker works for other links between files: Intent's `extends`, `implements`, `uses`, `behind` and
  `through` all point at modules.

## Optional: names inside strings

Intent's sentences use names: `"the @tickets whose @status is @Open"`. One more marker lets the server see them
without understanding the sentence:

```json
"let": { "arguments": [{ "type": "any", "declares": "derived" }, { "type": "string", "mentions": "@" }] }
```

Every `@word` in such a string is a reference to any kind. Templates such as `"Page {current} of {pageCount}"`
would use `"mentions": "{}"`. This is a separate step, because it reaches into strings, which the server
leaves alone today.

## What the editor gets

| Feature | From |
|---|---|
| Go to definition, in the file and across files | `declares`, `refers`, `imports`, `module` |
| Find references, and highlighting every use of the name under the cursor | the same index, read the other way |
| Rename | references plus the declaration. An exported name is renamed in the files that import it too |
| Hover | the declaring keyword's `description`, plus the declaration line |
| Unresolved name (a warning, not an error) | a `refers` with no match, so a compiler with stricter rules still has the last word |
| Completion of names where a name is expected | the declarations of the kinds `refers` asks for that are in scope |
| Outline with kinds, and workspace symbols ("go to `Ticket`") | `declares` |

Each server gets the same features: the JVM one for IntelliJ and the bundled one for VS Code and Neovim. The
npm and Maven libraries could offer the same index as `declarations(file)` and `resolve(file, range)`, so
compilers such as Intent's can drop their own lookup code.

## What stays out

- **Types.** `has(count, Int, "zero")` is still fine to the editor; the compiler judges it.
- **Members of a referenced declaration.** In `use(pager, Pager) { set(items, sorted) }`, `items` is a param
  of `Pager`. Reaching it needs "refers to a member of what argument 1 of the parent refers to". It's useful,
  but it is a second step: `{ "refers": "param", "of": "parent.1" }`.
- **Order and overloading.** Every name is visible in its whole scope. Two declarations with the same name and
  kind in one scope are a warning.

## Steps

1. **dsl-lang:** argument objects with `declares`, `refers` and `named`; `scope`; the index for one file.
   This already gives go-to-definition, references and rename within a file.
2. **dsl-lang:** `module` and `imports`; the index for the whole workspace. This gives clicking across files.
3. **dsl-lang:** `mentions` for strings; members (`of`).
4. **Intent**, after each step: mark up `compiler/dsl/schema.ts` (`.dsl/intent.json`). `tests/dsl.test.ts`
   checks that every name the compiler resolves in `apps/` and `lib/` is resolved the same way by the dsl-lang
   library: same declaration and same file and line. The editor and the compiler then never disagree on
   where a name leads.

## Open questions

- Kinds a reference can't tell apart: `see(count, 2)` can mean an element or a state value. A list of kinds
  covers it. A declaration of any of those kinds is a match, and the nearest scope wins.
- Should the server look for modules outside the workspace, for example in `node_modules/<pkg>/` as it does for
  schemas, so a published bundle library can be clicked into?
- Does `rest: true` also suit keywords such as `columns(id, subject, …)`, which refer to a list of fields?
