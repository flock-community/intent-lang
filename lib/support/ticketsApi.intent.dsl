contract("support.ticketsApi") {
    purpose("The support desk's tickets and comments over HTTP: what clients send, and what they get back.")
    language(2)

    import(support.tickets)

    event("ticketCreated", Ticket)  // a ticket was created, by anyone
    event("ticketSolved", Ticket)  // a ticket was solved, by anyone

    endpoint("listTickets", GET, "/tickets") {
        query("status", Maybe(Status))  // only tickets with this status; all when absent
        answers(200, List(Ticket))
    }

    endpoint("getTicket", GET, "/tickets/{id}") {
        path("id", ref(Ticket))
        answers(200, Ticket)
        answers(404, Problem)
    }

    endpoint("createTicket", POST, "/tickets") {
        body("subject", Text)
        body("customer", Text)
        body("priority", Priority)
        answers(201, Ticket)
        answers(400, Problem)
    }

    endpoint("solveTicket", POST, "/tickets/{id}/solve") {
        path("id", ref(Ticket))
        answers(200, Ticket)
        answers(404, Problem)
        answers(409, Problem)  // already solved
    }

    endpoint("addComment", POST, "/tickets/{id}/comments") {
        path("id", ref(Ticket))
        body("author", Text)
        body("text", Text)
        answers(201, Comment)
        answers(400, Problem)
        answers(404, Problem)
    }

    endpoint("listComments", GET, "/tickets/{id}/comments") {
        path("id", ref(Ticket))
        answers(200, List(Comment))
        answers(404, Problem)
    }

    example("a new ticket is open and can be fetched") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        see(createTicket.status, 201)
        see(createTicket.body.subject, "Printer on fire")
        see(createTicket.body.status, "Open")
    }

    example("listing, and a ticket that does not exist") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        call(listTickets, status = Open)
        see(listTickets.status, 200)
        call(getTicket, id = 999999)
        see(getTicket.status, 404)
    }

    example("solving and commenting on a new ticket") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        call(addComment, id = createTicket.body.id, author = "Sam", text = "On it")
        see(addComment.status, 201)
        see(addComment.body.body, "On it")
        call(listComments, id = createTicket.body.id)
        see(listComments.body, rows = 1)
        call(solveTicket, id = createTicket.body.id)
        see(solveTicket.status, 200)
        see(solveTicket.body.status, "Solved")
        call(solveTicket, id = createTicket.body.id)
        see(solveTicket.status, 409)
    }
}
