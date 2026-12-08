// A component whose contract stands in a file of its own: `implements(area.name)` as its first line (tests/dsl.test.ts).
bundle(test.paging) {
    purpose("Components that name the contract std.pager, each wrong in one way.")
    language(3)

    component(Short, "Leaves out a provided value, an operation and a listed element.", of = T) {
        implements(std.pager)  // expect: CONTRACT
        state {
            has(page, Int, 1)
        }
        derive {
            let(current, "@page")
        }
        screen {
            text(pageInfo, "Page {current}")
            button(previous, "Previous")
        }
        on(click, previous) {
            step("set @page to @page - 1")
        }
    }

    component(Both, "A block and a contract of another file.", of = T) {
        contract {
            provides(current, Int, "the page that is shown")
            screen {
                text(pageInfo)
            }
        }
        implements(std.pager)  // expect: DUPLICATE
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Late, "Names its contract after its body began.", of = T) {
        state {
            has(current, Int, 1)
        }
        implements(std.pager)  // expect: SYNTAX  // expect: CONTRACT
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Bare, "Behaviour, and no contract at all.") {  // expect: NO_CONTRACT
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Lost, "Names a contract that is nowhere.") {
        implements(std.noPager)  // expect: UNKNOWN_NAME
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Wire, "Names the contract of a service.") {
        implements(support.ticketsApi)  // expect: BAD_BINDING
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Lib, "Names a bundle.") {
        implements(std.feedback)  // expect: BAD_BINDING
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }

    component(Untyped, "Leaves out the contract's type parameter.") {  // expect: CONTRACT
        implements(std.pager)
        state {
            has(page, Int, 1)
        }
        derive {
            let(current, "@page")
            let(visible, "the @items")
        }
        screen {
            text(pageInfo, "Page {current}")
            button(previous, "Previous")
            button(next, "Next")
        }
        operation(goTo) {
            step("set @page to the given @page")
        }
    }

    component(Path, "Names a file.", of = T) {  // expect: NO_CONTRACT
        implements("lib/std/pager.intent.dsl")  // expect: SYNTAX
        state {
            has(current, Int, 1)
        }
        screen {
            text(pageInfo, "Page {current}")
        }
    }
}
