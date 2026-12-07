contract("support.deskApi") {
    purpose("The support desk's API for agents: every call carries an agent's API key (std.http.sendKey).")
    language(2)

    import(support.tickets)

    record("Health") {
        has("status", Text)
    }

    everyEndpoint { answers(401, Problem) }  // without a known key (std.http.apiKey)
    everyEndpoint { answers(403, Problem) }  // a caller the desk's access rules do not permit

    event("ticketAssigned", Ticket)  // a ticket got an assignee
    event("ticketSolved", Ticket)  // a ticket was solved

    endpoint("health", GET, "/health") {
        answers(200, Health)
    }

    endpoint("myTickets", GET, "/tickets/mine") {
        answers(200, List(Ticket))
    }

    endpoint("takeTicket", POST, "/tickets/{id}/take") {
        path("id", ref(Ticket))  // a ticket's id on the wire
        answers(200, Ticket)
        answers(404, Problem)
        answers(409, Problem)  // someone else has it
    }

    endpoint("solveTicket", POST, "/tickets/{id}/solve") {
        path("id", ref(Ticket))
        answers(200, Ticket)
        answers(404, Problem)
        answers(409, Problem)  // already solved
    }

    endpoint("addComment", POST, "/tickets/{id}/comments") {
        path("id", ref(Ticket))
        body("text", Text)
        answers(201, Comment)
        answers(400, Problem)
        answers(404, Problem)
    }

    example("anyone may ask whether the desk is up") {
        call(health)
        see(health.status, 200)
        see(health.body.status, "ok")
    }
}
