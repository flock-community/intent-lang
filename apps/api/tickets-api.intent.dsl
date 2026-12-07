app("TicketsApi") {
    purpose("The support desk's tickets and comments, as an HTTP API.")
    language(2)

    import(support.tickets)

    implements(support.ticketsApi)

    state {
        stored("tickets", List(Ticket)) {
            columns(id, subject, customer, priority, status, assignee)
            row(1, "Cannot log in after reset", "Mara Jansen", Urgent, Open, "Sam")
            row(2, "Invoice shows wrong VAT", "Piet de Vries", High, Open, "Alex")
            row(3, "Feature request: dark mode", "Lena Smit", Low, Pending, "Sam")
            row(4, "App crashes on upload", "Joost Bakker", Urgent, Pending, "Alex")
            row(5, "Change billing address", "Eva Visser", Normal, Solved, "Sam")
            row(6, "Export to CSV is empty", "Tom Mulder", High, Open, nothing)
            row(7, "Password rules unclear", "Iris de Boer", Normal, Open, "Alex")
            row(8, "Refund for double charge", "Noah Peters", Urgent, Open, nothing)
        }
        stored("comments", List(Comment)) {
            columns(ticket, author, body)
            row(1, "Mara Jansen", "I reset my password but the login page keeps rejecting it.")
            row(1, "Sam", "Thanks Mara, looking into it now.")
        }
    }

    endpoint("listTickets") {
        answer("200 with the @tickets whose @status is @status (every ticket when @status is absent) sorted by @id, highest first")
    }

    endpoint("getTicket") {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        answer("200 with that ticket")
    }

    endpoint("createTicket") {
        if("@subject, trimmed, is blank") {
            answer("400 'Subject is required'")
        }
        if("@customer, trimmed, is blank") {
            answer("400 'Customer is required'")
        }
        step("add a @Ticket to the end of @tickets with @id = the highest @id in @tickets + 1, or 1 when there is none, @subject and @customer trimmed, the given @priority, @status @Open and @assignee = nothing")
        step("publish @ticketCreated with the new ticket")
        answer("201 with the new ticket")
    }

    endpoint("solveTicket") {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        if("that ticket is @Solved") {
            answer("409 'Already solved'")
        }
        step("set its @status to @Solved")
        step("publish @ticketSolved with the ticket")
        answer("200 with the ticket")
    }

    endpoint("addComment") {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        if("@text, trimmed, is blank") {
            answer("400 'Comment is empty'")
        }
        step("add a @Comment to the end of @comments with @ticket = @id, @author trimmed and @body = @text trimmed")
        if("the ticket is @Open") {
            step("set its @status to @Pending")
        }
        answer("201 with the new comment")
    }

    endpoint("listComments") {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        answer("200 with the @comments whose @ticket is @id, in their order")
    }

    always {
        see(id, atLeast(1), every = listTickets.body)
        see(createTicket.status, below(500))
    }

    example("listing tickets") {
        call(listTickets)
        see(listTickets.status, 200)
        see(listTickets.body, rows = 8)
        see(listTickets.body[1].id, 8)
        call(listTickets, status = Open)
        see(listTickets.body, rows = 5)
        see(listTickets.body[2].subject, "Password rules unclear")
    }

    example("getting one ticket") {
        call(getTicket, id = 4)
        see(getTicket.status, 200)
        see(getTicket.body.subject, "App crashes on upload")
        see(getTicket.body.priority, "Urgent")
        call(getTicket, id = 99)
        see(getTicket.status, 404)
        see(getTicket.body.error, "No such ticket")
    }

    example("creating a ticket") {
        call(createTicket, subject = "  Printer on fire ", customer = "Ann", priority = Urgent)
        see(createTicket.status, 201)
        see(createTicket.body.id, 9)
        see(createTicket.body.subject, "Printer on fire")
        see(createTicket.body.status, "Open")
        see(ticketCreated.body.id, 9)
        see(ticketCreated.body.subject, "Printer on fire")
        call(listTickets)
        see(listTickets.body, rows = 9)
    }

    example("creating needs a subject and a customer") {
        call(createTicket, subject = "   ", customer = "Ann", priority = Low)
        see(createTicket.status, 400)
        see(createTicket.body.error, "Subject is required")
        see(ticketCreated, absent)
        call(createTicket, subject = "Hi", priority = Low)
        see(createTicket.status, 400)
        see(createTicket.body.error, "customer is required")
        call(createTicket, subject = "Hi", customer = "Ann", priority = Soon)
        see(createTicket.status, 400)
        see(createTicket.body.error, "priority must be one of Urgent, High, Normal, Low")
    }

    example("solving a ticket") {
        call(solveTicket, id = 8)
        see(solveTicket.status, 200)
        see(solveTicket.body.status, "Solved")
        see(ticketSolved.body.id, 8)
        call(solveTicket, id = 8)
        see(solveTicket.status, 409)
        see(ticketSolved, absent)
        see(solveTicket.body.error, "Already solved")
    }

    example("commenting") {
        call(addComment, id = 7, author = "Sam", text = " Checking the rules. ")
        see(addComment.status, 201)
        see(addComment.body.body, "Checking the rules.")
        call(getTicket, id = 7)
        see(getTicket.body.status, "Pending")
        call(listComments, id = 1)
        see(listComments.body, rows = 2)
        see(listComments.body[1].author, "Mara Jansen")
        call(addComment, id = 7, author = "Sam", text = "")
        see(addComment.status, 400)
    }

    example("kept after a restart") {
        call(createTicket, subject = "Printer on fire", customer = "Ann", priority = Urgent)
        restart
        call(getTicket, id = 9)
        see(getTicket.status, 200)
        see(getTicket.body.subject, "Printer on fire")
        call(createTicket, subject = "Scanner too", customer = "Ann", priority = Low)
        see(createTicket.body.id, 10)
    }

    example("no such ticket, wherever it is asked for") {
        call(solveTicket, id = 99)
        see(solveTicket.status, 404)
        see(solveTicket.body.error, "No such ticket")
        call(addComment, id = 99, author = "Sam", text = "Hello")
        see(addComment.status, 404)
        see(addComment.body.error, "No such ticket")
        call(listComments, id = 99)
        see(listComments.status, 404)
        see(listComments.body.error, "No such ticket")
    }
}
