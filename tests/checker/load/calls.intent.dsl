app("CallsChecks") {
    language(2)

    import(support.tickets)

    uses(support.ticketsApi, as = tickets) {
        testedWith("apps/api/tickets-api.intent.dsl")
    }

    state {
        has("rows", List(Ticket), listOf())
    }

    screen {
        button("reload", "Reload")
        button("open", "Open")
        list("rows", of = Ticket) {
            text("subject")
        }
    }

    on(start) {
        step("call tickets.listTickets")
    }

    on(click, reload) {
        step("call @tickets.listTicket")  // expect: UNKNOWN_NAME
    }

    on(click, open) {
        step("call @tickets.getTicket with @id = 1")  // expect: NO_HANDLER
    }

    on(answer, of = tickets.listTickets) {
        step("set rows to its body")
    }

    on(answer, of = tickets.deleteTicket) {  // expect: UNKNOWN_NAME
        step("set rows to its body")
    }

    on(answer, of = shop.listTickets) {  // expect: UNKNOWN_NAME
        step("set rows to its body")
    }

    on(event, of = tickets.ticketCreated) {
        step("add its body at the start of rows")
    }

    on(event, of = tickets.ticketDeleted) {  // expect: UNKNOWN_NAME
        step("set rows to []")
    }

    example("loads") {
        see(rows, rows = 8)
        call(tickets.createTicket, subject = "A", customer = "B", priority = Low)
        call(tickets.makeTicket, subject = "A")  // expect: UNKNOWN_NAME
        call(tickets.createTicket, title = "A")  // expect: UNKNOWN_NAME
    }
}
