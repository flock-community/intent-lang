app("CallsFit") {
    language(2)

    import(support.tickets)

    uses(support.ticketsApi, as = tickets) {
        testedWith("apps/api/tickets-api.intent.dsl")
    }

    state {
        has("rows", List(Ticket), listOf())
        has("draft", Text, "")
        has("count", Int, 0)
        has("last", Text, "")
    }

    screen {
        text("count")
        button("add", "Add")
        button("bad", "Bad")
        button("add2", "Add 2")
    }

    on(click, add) {
        step("call @tickets.createTicket with @subject = @draft, @customer = 'Web' and @priority = @Normal")
    }

    on(click, bad) {
        step("call @tickets.createTicket with @subject = @count, @customer = 'Web' and @priority = @Normal")  // expect: TYPE
    }

    on(click, add2) {
        step("call @tickets.createTicket with @subjekt = @draft, @customer = 'Web' and @priority = @Normal")  // expect: UNKNOWN_NAME
    }

    on(answer, of = tickets.createTicket) {
        if("its status is 201") {
            step("set @last to its body's @subject")
            step("set @count to its body")  // expect: TYPE
            step("set @last to the error")
            step("set @last to its body's @body")  // expect: UNKNOWN_NAME
        }
    }

    on(event, of = tickets.ticketCreated) {
        step("set @last to its body's @customer")
    }
}
