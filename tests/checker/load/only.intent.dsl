app("OnlyChecks") {
    purpose("A manifest: `only` names what the app may use of an api, and the checker holds it to that.")
    language(2)

    import(support.tickets)

    uses(support.ticketsApi, as = tickets, only = listOf(listTickets, getTicket, closeAll))  // expect: UNKNOWN_NAME  # expect: UNDECLARED  # expect: UNUSED

    state {
        has("rows", List(Ticket), listOf())
    }

    screen {
        button("reload", "Reload")
        button("add", "Add")
        list("rows", of = Ticket) {
            text("subject")
        }
    }

    on(click, reload) {
        step("call @tickets.listTickets")
    }

    on(answer, of = tickets.listTickets) {
        step("set @rows to its body")
    }

    on(click, add) {
        step("call @tickets.createTicket with @subject = 'x'")
    }

    on(answer, of = tickets.createTicket) {
        step("set @rows to the @rows")
    }
}
