app(ImportChecks) {
    purpose("A name that only arrives through another spec must be imported directly.")
    language(2)

    uses(support.ticketsApi, as = tickets)

    examplesWith {
        wire(tickets, "apps/api/tickets-api.intent.dsl")
    }

    state {
        has(rows, List(Ticket), listOf())  // expect: IMPORT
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
        step("if its status is 200, set @rows to its body")
    }

    example("loads") {
        see(rows, rows = 8)
    }
}
