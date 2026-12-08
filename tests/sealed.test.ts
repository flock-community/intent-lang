// Sealed components: a call of an operation and the handler of an event are linked while a spec is
// expanded. The expanded spec holds the operation's steps where it was called, with what the call gave
// in the place of "the given @p", and the user's `on(event, …)` steps where the event is published, with
// the published value in the place of "its body". Nothing of the contract is left in it.
import assert from "node:assert/strict";
import { load } from "../compiler/load.ts";
import { parse, parseSyntax } from "../compiler/parse.ts";
import { printApp } from "../compiler/print.ts";

const spec = `app(Linked) {
    purpose("Calls and events of a sealed component, as they are linked.")
    language(3)

    component(Pager, "Pages through a list.", of = T, as = footer) {
        contract {
            param(items, List(T), "the list to show one page at a time")
            param(size, Int, "how many rows a page has", default = 2)
            provides(visible, List(T), "the items on the page that is shown")
            provides(current, Int, "the page that is shown")
            operation(goTo, "shows that page, or the last page when there are fewer") {
                param(page, Int)
            }
            operation(reset, "shows the first page")
            event(pageChanged, Int, "the page that is now shown")
            event(wrapped, Text, "said when the first page is asked for")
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
            let(pageCount, Int, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, Int, "the smaller of @page and @pageCount")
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
        on(click, previous) {
            step("call @show with page = @current - 1")
        }
        on(click, next) {
            step("call @show with page = @current + 1")
        }
        operation(goTo) {
            step("call @show with page = the given @page")
        }
        operation(reset) {
            step("call @show with page = 1")
            step("publish @wrapped with 'first'")
        }
        operation(show) {
            if("the given @page is above 0") {
                step("set @page to the given @page")
            }
            step("publish @pageChanged with @current")
        }
    }

    component(Toast, "A message that stays until it is dismissed.") {
        contract {
            operation(show, "shows the message") {
                param(message, Text)
            }
            screen {
                text(message)
                button(dismiss)
            }
        }
        state {
            has(message, Text, "")
        }
        screen {
            text(message, "{message}") {
                visibleWhen("@message is not empty")
            }
            button(dismiss, "Dismiss") {
                visibleWhen("@message is not empty")
            }
        }
        on(click, dismiss) {
            step("clear @message")
        }
        operation(show) {
            step("set @message to the given @message")
        }
    }

    record(Row) {
        has(label, Text)
    }

    state {
        has(rows, List(Row)) {
            columns(label)
            row("one")
            row("two")
            row("three")
        }
        has(search, Text, "")
        has(turns, Int, 0)
        has(wanted, Int, 1)
    }

    derive {
        let(found, "the @rows whose @label contains @search")
    }

    screen {
        field(search, "Search")
        list(shown, of = Row, is = "@pager.visible") {
            text(label)
        }
        text(where, "Page {pager.current}, turned {turns} times")
        button(first, "First")
        button(jump, "Jump")
        use(pager, Pager) {
            set(items, found)
        }
        use(toast, Toast)
    }

    on(type, search) {
        step("call @pager.reset")
    }

    on(click, first) {
        step("call @toast.show with message = 'First page', followed by ' again' when @turns is above 1")
        step("call @pager.goTo with page = 1")
    }

    on(click, jump) {
        step("call @pager.goTo with page = @wanted + 1")
    }

    on(event, pager.pageChanged) {
        step("increase @turns by 1")
        step("call @toast.show with message = 'Page <its body>'")
    }

    example("paging") {
        see(pager.pageInfo, "Page 1 of 2")
        click(pager.next)
        see(toast.message, "Page 2")
        see(where, "Page 2, turned 1 times")
        see(label, "three", row = 1)
        click(toast.dismiss)
        see(toast.message, hidden)
        click(first)
        see(pager.previous, disabled)
        click(jump)
        see(pager.next, disabled)
    }
}
`;

const errors = (src: string) => parse(src).diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code} ${d.message}`);
assert.deepEqual(errors(spec), [], "the spec checks");
const app = parse(spec).app!;
const expanded = printApp(app);
/** The steps of one handler of the expanded spec, as printed. */
const handler = (head: string, text = expanded) => {
  const from = text.indexOf(`    on(${head}) {`);
  assert.ok(from >= 0, `the expanded spec has on(${head})`);
  return text.slice(from, text.indexOf("\n    }", from)).split("\n").slice(1).map((l) => l.trim());
};

// A call is the operation's steps, and a private operation's steps in turn; a literal stands as it is.
assert.deepEqual(handler("type, search"), ['if("1 is above 0") {', 'step("set @pager.page to 1")', "}", 'step("increase @turns by 1")', `step("set @toast.message to 'Page <@pager.current>'")`], "reset → show → the app's handler of pageChanged; nobody hears `wrapped`");
// A value that is more than a text, a number or a name stands in parentheses, once.
assert.deepEqual(handler("click, jump").slice(0, 3), ['if("(@wanted + 1) is above 0") {', 'step("set @pager.page to (@wanted + 1)")', "}"], "the argument in parentheses, not twice");
assert.ok(handler("click, first")[0] === `step("set @toast.message to ('First page', followed by ' again' when @turns is above 1)")`, handler("click, first")[0]);
// The component's own handlers call its private operation: the event reaches the app from there too.
assert.deepEqual(handler("click, pager.next"), ['if("(@pager.current + 1) is above 0") {', 'step("set @pager.page to (@pager.current + 1)")', "}", 'step("increase @turns by 1")', `step("set @toast.message to 'Page <@pager.current>'")`]);
// Nothing of the contract is left: no call, no publish, no operation, no event handler, no place left open.
for (const gone of ["call @", "publish @", "the given", "its body", "operation(", "contract", "on(event", "wrapped", "\u27E6"]) assert.ok(!expanded.includes(gone), `the expanded spec has no \`${gone}\``);
assert.ok(!app.handlers.some((h) => h.verb === "event"), "the app's handler of the event is inlined, so it is no handler of the app");
// An operation's step is at the line of the call that asked for it, and a step of the app's handler of an
// event at its own line: both are where the app's author wrote them.
const jump = app.handlers.find((h) => h.verb === "click" && h.target === "jump")!;
const lineOf = (text: string) => spec.split("\n").findIndex((l) => l.includes(text)) + 1;
const callLine = lineOf("call @pager.goTo with page = @wanted + 1");
assert.deepEqual(jump.stepLines, [callLine, callLine, lineOf('step("increase @turns by 1")'), lineOf("message = 'Page <its body>'")], `the lines of the inlined steps (got ${jump.stepLines})`);
// The expanded spec is a spec: it reads back, and holds the same handlers when it is expanded again.
const back = parse(expanded);
assert.deepEqual(back.diagnostics.filter((d) => d.level === "error").map((d) => `${d.line}:${d.code} ${d.message}`), [], "the expanded spec checks");
assert.equal(printApp(back.app!), expanded, "and prints the same again");

// What the call gives, in a text of the operation: a text is said as it is, a name fills the hole, and a
// phrase with a text of its own cannot stand in a text.
const said = (call: string) => `app(Said) {
    purpose("An operation that puts what it is given in a text.")
    language(3)

    component(Note, "A line of text.") {
        contract {
            operation(say, "shows who is greeted") {
                param(who, Text)
            }
            screen {
                text(line)
            }
        }
        state {
            has(line, Text, "")
        }
        screen {
            text(line, "{line}")
        }
        operation(say) {
            step("set @line to \\"Hello {the given @who}!\\"")
        }
    }

    state {
        has(name, Text, "Ada")
    }

    screen {
        button(greet, "Greet")
        use(note, Note)
    }

    on(click, greet) {
        step("${call}")
    }

    example("greeting") {
        click(greet)
        see(note.line, "Hello Ada!")
    }
}
`;
const step = (call: string) => {
  assert.deepEqual(errors(said(call)), [], call);
  return handler("click, greet", printApp(parse(said(call)).app!));
};
assert.deepEqual(step("call @note.say with who = 'Ada'"), [`step("set @note.line to 'Hello Ada!'")`], "a text in a text");
assert.deepEqual(step("call @note.say with who = @name"), [`step("set @note.line to 'Hello {@name}!'")`], "a name in the hole");
assert.ok(errors(said("call @note.say with who = 'Ada' when @name is empty, otherwise @name")).some((e) => /^\d+:STEP /.test(e)), "a phrase with a text of its own cannot stand in a text: STEP");

// The standard library's components, as the apps of this repository use them: the expansion sets the
// component's state in the component's name, as the apps did themselves before components were sealed.
const helpdesk = printApp(load(new URL("../apps/12-helpdesk-bundled.intent.dsl", import.meta.url).pathname, { ignoreLock: true }).app!);
assert.ok(helpdesk.includes('step("set @pager.page to 1")') && /step\("set @toast\.message to /.test(helpdesk), "Pager.goTo and Toast.show are inlined in the helpdesk");
assert.ok(!/call @|operation\(|the given/.test(helpdesk), "and nothing of their contracts is left");

console.log("ok sealed: calls and events are inlined (private operations, parentheses, texts, dropped events, lines), and the expanded spec reads back");
