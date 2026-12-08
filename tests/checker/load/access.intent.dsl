app(AccessChecks) {
    purpose("The access block's checks: names, roles, the typed forms of a condition, rows, contracts.")
    language(3)

    profile(api)

    contract {
        event(ticketMoved, Ticket, "ticket moved")

        endpoint(health, GET, "/health", "health")

        endpoint(listTickets, GET, "/tickets", "list tickets")

        endpoint(solveTicket, POST, "/tickets/{id}/solve", "solve ticket") {
            path(id, ref(Ticket))
        }

        endpoint(moveTicket, POST, "/tickets/{id}/move", "move ticket") {
            path(id, ref(Ticket))
            body(weight, Int)
        }

        endpoint(deleteTicket, DELETE, "/tickets/{id}", "delete ticket") {
            path(id, ref(Ticket))
        }

        endpoint(archive, POST, "/archive", "archive")

        endpoint(describe, GET, "/describe", "describe") {  // expect: CONTRACT
            answers(200, Text)
            answers(401, Problem)
        }
    }

    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-1", "Ann")
            row("k-lin-2", "Lin")
        }
    }

    choice(Role, Agent, Lead)
    choice(Status, Open, Archived)
    choice(Size, Small, Large)

    record(Grant) {
        has(who, Text)
        has(role, Role)
    }

    record(Project) {
        has(id, Int)
        has(owner, Text)
        has(members, List(Text), listOf())
        has(note, Text, "")
    }

    record(Ticket) {
        has(id, Int)
        has(assignee, Text)
        has(status, Status, Open)
        has(project, ref(Project))
        has(size, Size, Small)
    }

    state {
        stored(grants, List(Grant)) {
            columns(who, role)
            row("Ann", Agent)
            row("Lin", Lead)
        }
        has(tickets, List(Ticket), listOf())
        has(projects, List(Project), listOf())
        has(limit, Int, 100)
    }

    access {
        roles(grants)
        rule("anyone, without a key, may call @health")
        rule("an @Agnt may call @listTickets")  // expect: UNKNOWN_NAME
        rule("an @Agent may call @solveTicket when that ticket's @assignee is the @caller")  // expect-not: ACCESS
        rule("an @Agent may call @health when the caller looks trustworthy")  // expect: ACCESS
        rule("an @Agent may call @listTickets when that ticket's @assignee is the @caller")  // expect: NO_ROW
        rule("no one may call @deleteTicket")  // expect: ACCESS
        rule("an @Agent may call @solveTicket when the @caller is in that ticket's @project's @members")  // expect-not: HOME
        rule("an @Agent may call @moveTicket when that ticket's @project's @note is the @caller")  // expect-not: TYPE
        rule("an @Agent may call @moveTicket when that ticket's @status is the @caller")  // expect: TYPE
        rule("an @Agent may call @moveTicket when that ticket is @Archived")  // expect-not: TYPE
        rule("an @Agent may call @moveTicket when that ticket is @Large")  // expect-not: TYPE
        rule("no one may call @moveTicket when that ticket is @Lead")  // expect: TYPE
        rule("a @Small may call @listTickets")  // expect: TYPE
        rule("an @Agent may call @moveTicket when @id is at most 3")  // expect: TYPE
        rule("an @Agent may call @moveTicket when @weight is at most @limit")  // expect-not: TYPE
        rule("an @Agent may call @moveTicket when @weight is at most 'heavy'")  // expect: TYPE
        rule("an @Agent may call @moveTicket when @color is at most 3")  // expect: UNKNOWN_NAME
        rule("an @Agent may hear @ticketMoved when that ticket's @assignee is the @caller")  // expect: NO_ROW
        rule("an @Agent may hear @ticketMoved when its body's @assignee is the @caller")  // expect-not: ACCESS
        rule("an @Agent may call @moveTicket when its body's @assignee is the @caller")  // expect: ACCESS
        rule("an @Agent may call @ticketMoved")  // expect: UNKNOWN_NAME
        rule("anyone may call @moveTicket when @weight is at most 3")  // expect: ACCESS
        rule("an @Agent may call every event")  // expect: ACCESS
        rule("a @Lead may call @listTickets, @solveTicket, @moveTicket, @deleteTicket and @describe")
        rule("an @Agent may hear @ticketMoved when @weight is at most 3")  // expect: ACCESS
    }

    endpoint(health) {
        answer("200 with 'ok'")
    }

    endpoint(listTickets) {
        answer("200 with the @tickets")
    }

    endpoint(solveTicket) {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        step("set its @status to @Archived")
        answer("200 with the ticket")
    }

    endpoint(moveTicket) {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        step("publish @ticketMoved with the ticket")
        answer("200 with the ticket")
    }

    endpoint(deleteTicket) {
        answer("204")
    }

    endpoint(archive) {  // expect: UNGRANTED
        answer("204")
    }

    endpoint(describe) {
        answer("200 with 'tickets'")
    }

    example("acting as someone") {
        call(listTickets, as("Ann"))
        see(listTickets.status, 200)
        call(listTickets, as("Zed"))  // expect: ACCESS
        call(listTickets, as("Ann"), header(`x-api-key`, "k-lin-2"))  // expect: STEP
        see(`audit[1]`.caller, "Ann")
        see(`audit[1]`.color, "red")  // expect: UNKNOWN_NAME
        see(`audit[1]`.decision, "maybe")  // expect: STEP
        see(`audit[1]`.rules, "[\"tests/checker/load/access.intent.dsl:80\"]")  // expect-not: STEP
        see(`audit[1]`.rules, "[\"tests/checker/load/access.intent.dsl:79\"]")  // expect: STEP
        see(`audit[1]`.rules, "[\"tests/checker/load/access.intent.dsl:80\",\"tests/checker/load/access.intent.dsl:152\"]")  // expect: STEP
        see(`audit[1]`.rules, "[\"another-api.intent.dsl:79\"]")  // expect-not: STEP
        see(`audit[1]`.rules, "[]")  // expect-not: STEP
        see(audit, rows = 1)
    }
}
