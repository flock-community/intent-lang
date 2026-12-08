// What an app's examples run with stands in `examplesWith`: `testedWith` is not a word of the language, and at
// the top of an app the block holds `wire` lines only, so far (tests/dsl.test.ts).
app(Wires) {
    purpose("The words around `wire`, each mistake on its line.")
    language(3)
    import(support.tickets)

    uses(support.ticketsApi, as = tickets) {
        testedWith("apps/api/tickets-api.intent.dsl")  // expect: SYNTAX
    }

    examplesWith {
        wire(tickets, "apps/api/tickets-api.intent.dsl")
        wire(tickets)  // expect: SYNTAX
        set(size, 2)  // expect: NOT_YET
        has(rows, List(Ticket), listOf())  // expect: NOT_YET
    }

    component(Counter) {
        contract {
            param(step, Int, "how much a click adds", default = 1)
            provides(count, Int, "the clicks so far, times the step")
            screen {
                button(up)
            }
            example("counts") {
                click(up)
                see(count, 2)
            }
        }
        examplesWith {
            set(step, 2)
            wire(tickets, "apps/api/tickets-api.intent.dsl")  // expect: SYNTAX
        }
        state {
            has(count, Int, 0)
        }
        screen {
            button(up, "Up")
        }
        on(click, up) {
            step("increase @count by @step")
        }
    }

    state {
        has(rows, List(Ticket), listOf())
    }

    screen {
        list(rows, of = Ticket) {
            text(subject)
        }
    }

    on(start) {
        step("call @tickets.listTickets")
    }

    on(answer, tickets.listTickets) {
        step("set @rows to its body")
    }

    example("the tickets are there") {
        see(rows, rows = 8)
    }
}
