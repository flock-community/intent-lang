app("TicketsUi") {
    purpose("A small front end for the tickets API: list, add and solve tickets.")
    purpose("The list stays up to date when other agents add or solve tickets.")
    language(2)
    import(support.tickets)

    uses(support.ticketsApi, as = tickets) {
        testedWith("apps/api/tickets-api.intent.dsl")
    }

    state {
        has("rows", List(Ticket), listOf())  // the tickets, newest first
        has("draft", Text, "")
        has("problem", Text, "")
    }

    screen {
        field("draft", "New ticket")
        button("add", "Add") {
            enabledWhen("@draft is not blank")
        }
        text("problem") {
            visibleWhen("problem is not empty")
        }
        list("rows", of = Ticket) {
            text("subject")
            text("status")
            button("solve", "Solve") {
                enabledWhen("its @status is not @Solved")
            }
        }
    }

    on(start) {
        step("call @tickets.listTickets")
    }

    on(answer, of = tickets.listTickets) {
        if("its status is 200") {
            step("set @rows to its body")
        }
    }

    on(click, add) {
        step("call @tickets.createTicket with @subject = @draft, @customer = 'Web' and @priority = @Normal")
    }

    on(answer, of = tickets.createTicket) {
        if("its status is 201") {
            step("clear @draft and @problem")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(click, solve) {
        step("call @tickets.solveTicket with @id = the @id of that ticket")
    }

    on(answer, of = tickets.solveTicket) {
        if("its status is 200") {
            step("clear @problem")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(event, of = tickets.ticketCreated) {
        if("no row in @rows has its body's @id") {
            step("add its body at the start of @rows")
        }
    }

    on(event, of = tickets.ticketSolved) {
        step("replace the row in @rows with the same @id as its body by its body")
    }

    example("the list loads from the api") {
        see(rows, rows = 8)
        see(subject, "Refund for double charge", row = 1)
        see(status, "Open", row = 1)
    }

    example("adding a ticket") {
        see(add, disabled)
        type("Printer on fire", into = draft)
        see(add, enabled)
        click(add)
        see(rows, rows = 9)
        see(subject, "Printer on fire", row = 1)
        see(draft, "")
        see(problem, hidden)
    }

    example("solving a ticket") {
        click(solve, row = "Refund for double charge")
        see(status, "Solved", row = 1)
        see(solve, disabled, row = 1)
    }

    example("another agent adds a ticket") {
        call(tickets.createTicket, subject = "Coffee machine broken", customer = "Iris", priority = Low)
        see(rows, rows = 9)
        see(subject, "Coffee machine broken", row = 1)
    }

    example("another agent solves a ticket first") {
        call(tickets.solveTicket, id = 8)
        see(status, "Solved", row = 1)
        see(solve, disabled, row = 1)
        see(problem, hidden)
    }
}
