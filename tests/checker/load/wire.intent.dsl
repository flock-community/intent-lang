app(WireChecks) {
    purpose("`examplesWith { wire(alias, \"file\") }` names the module that answers a `uses` in the app's own examples: one wire for a `uses`, and a `uses` that the examples reach has one.")
    language(2)

    import(support.tickets)

    uses(support.ticketsApi, as = tickets)

    uses(support.ticketsApi, as = other)  // expect-not: STEP

    uses(support.deskApi, as = desk)

    examplesWith {
        wire(tickets, "apps/api/tickets-api.intent.dsl")  // expect-not: DUPLICATE
        wire(tickets, "apps/api/tickets-api.intent.dsl")  // expect: DUPLICATE
        wire(ticket, "apps/api/tickets-api.intent.dsl")  // expect: UNKNOWN_NAME
        wire(support.ticketsApi, "apps/api/tickets-api.intent.dsl")  // expect: SYNTAX
        wire(desk, "apps/api/no-such-api.intent.dsl")  // expect: UNKNOWN_NAME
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

    example("another client's call needs a module that answers it") {
        call(tickets.createTicket, subject = "A", customer = "B", priority = Low)  // expect-not: STEP
        call(other.createTicket, subject = "A", customer = "B", priority = Low)  // expect: STEP
        steer(tickets, loseAnswer)  // expect-not: STEP
        steer(other, loseAnswer)  // expect: STEP
    }
}
