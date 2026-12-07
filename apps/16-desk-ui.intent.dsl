app("DeskUi") {
    purpose("An agent's own tickets, after signing in with their API key.")
    purpose("The list follows changes made elsewhere: a ticket taken in another tab shows up here.")
    purpose("The desk tells each agent only about their own tickets; a lead hears about every ticket.")
    language(2)
    import(support.tickets)

    uses(support.deskApi, as = desk) {
        testedWith("apps/api/desk-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, apiKey)
        }
    }

    state {
        has("apiKey", Text, "")  // the key the agent signed in with
        has("mine", List(Ticket), listOf())  // the agent's tickets, as the desk last listed them
        has("problem", Text, "")
        has("heard", Int, 0)  // the ticket events this screen heard since signing in
    }

    screen {
        field("apiKey", "API key")
        button("signIn", "Show my tickets") {
            enabledWhen("@apiKey is not blank")
        }
        text("problem") {
            visibleWhen("problem is not empty")
        }
        text("updates", "Updates: {heard}")
        list("mine", of = Ticket) {
            text("subject")
            text("status")
            button("solve", "Solve") {
                enabledWhen("its @status is not @Solved")
            }
        }
    }

    on(click, signIn) {
        step("set @heard to 0")
        step("call @desk.myTickets")
    }

    on(answer, of = desk.myTickets) {
        if("its status is 200") {
            step("set @mine to its body and clear @problem")
        }
        elseIf("its status is 401") {
            step("clear @mine and set @problem to the error")
        }
        else {
            step("set @problem to 'Could not load your tickets'")
        }
    }

    on(click, solve) {
        step("call @desk.solveTicket with @id = the @id of that ticket")
    }

    on(answer, of = desk.solveTicket) {
        if("its status is 200") {
            step("clear @problem")
        }
        elseIf("its status is 401, 403, 404 or 409") {
            step("set @problem to the error")
        }
        else {
            step("set @problem to 'Could not solve the ticket'")
        }
    }

    on(event, of = desk.ticketSolved) {
        step("increase @heard by 1")
        step("replace the ticket in @mine with the same @id as its body by its body")
    }

    on(event, of = desk.ticketAssigned) {
        step("increase @heard by 1")
        step("call @desk.myTickets")
    }

    example("a wrong key") {
        type("k-bob-0000", into = apiKey)
        click(signIn)
        see(problem, "Unknown API key")
        see(mine, rows = 0)
    }

    example("Sam's own tickets") {
        see(signIn, disabled)
        type("k-sam-91bc", into = apiKey)
        click(signIn)
        see(mine, rows = 2)
        see(subject, "Feature request: dark mode", row = 1)
        see(problem, hidden)
    }

    example("Sam solves a ticket") {
        type("k-sam-91bc", into = apiKey)
        click(signIn)
        click(solve, row = "Cannot log in after reset")
        see(status, "Solved", row = 2)
        see(solve, disabled, row = 2)
    }

    example("a ticket Sam takes in another tab shows up") {
        type("k-sam-91bc", into = apiKey)
        click(signIn)
        call(desk.takeTicket, as("Sam"), id = 4)
        see(mine, rows = 3)
        see(subject, "Export to CSV is empty", row = 1)
    }

    example("a lead solves Sam's ticket elsewhere, and Sam's list follows") {
        type("k-sam-91bc", into = apiKey)
        click(signIn)
        call(desk.solveTicket, as("Lin"), id = 1)
        see(status, "Solved", row = 2)
        see(solve, disabled, row = 2)
        see(updates, "Updates: 1")
    }

    example("Sam hears only about his own tickets") {
        type("k-sam-91bc", into = apiKey)
        click(signIn)
        call(desk.takeTicket, as("Ann"), id = 4)
        see(updates, "Updates: 0")
        call(desk.solveTicket, as("Ann"), id = 2)
        see(updates, "Updates: 0")
        call(desk.solveTicket, as("Lin"), id = 3)
        see(updates, "Updates: 1")
    }

    example("a lead hears about every ticket") {
        type("k-lin-44d0", into = apiKey)
        click(signIn)
        see(mine, rows = 0)
        call(desk.takeTicket, as("Sam"), id = 4)
        see(updates, "Updates: 1")
        call(desk.solveTicket, as("Ann"), id = 2)
        see(updates, "Updates: 2")
    }

    example("before signing in, nothing arrives") {
        call(desk.takeTicket, as("Ann"), id = 4)
        see(mine, rows = 0)
        see(problem, hidden)
    }
}
