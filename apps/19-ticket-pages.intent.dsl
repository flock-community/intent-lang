app("TicketPages") {
    purpose("Tickets on two pages: a list, and one page per ticket with its own address.")
    language(2)
    choice("Status", Open, Solved)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("status", Status)
    }

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject, status)
            row(1, "Printer on fire", Open)
            row(2, "Invoice shows wrong VAT", Open)
            row(3, "Dark mode", Solved)
        }
        has("visits", Int, 0)  // how often a ticket page was opened
    }

    screen("list", "/") {
        text("openCount", "{the number of @tickets that are @Open} open")
        list("tickets", of = Ticket) {
            text("subject")
            text("status")
            button("open", "Open")
        }
    }

    screen("ticket", "/tickets/{id}") {
        path("id", Int)
        text("title", is = "\"#{@id} {the @subject of the ticket whose @id is @id, or \"No such ticket\" when there is none}\"")
        text("state", is = "'{the @status of the ticket whose @id is @id, or '\" when there is none}\"")
        text("seen", "Ticket pages opened: {@visits}")
        button("solve", "Solve") {
            enabledWhen("there is a ticket whose @id is @id and that ticket is @Open")
        }
        button("back", "Back")
    }

    on(click, open) {
        step("go to @ticket with @id = the @id of that ticket")
    }

    on(click, solve) {
        if("there is a ticket whose @id is @id") {
            step("set the @status of that ticket to @Solved")
        }
        step("go back")
    }

    on(click, back) {
        step("go back")
    }

    on(open, of = ticket) {
        step("increase @visits by 1")
    }

    example("from the list to a ticket and back") {
        see(openCount, "2 open")
        see(tickets, rows = 3)
        see(subject, "Invoice shows wrong VAT", row = 2)
        see(status, "Open", row = 2)
        click(open, row = 2, of = tickets)
        see(screen, ticket)
        see(path, "/tickets/2")
        see(title, "#2 Invoice shows wrong VAT")
        see(seen, "Ticket pages opened: 1")
        click(solve)
        see(screen, list)
        see(openCount, "1 open")
    }

    example("a ticket by its address") {
        open("/tickets/3")
        see(title, "#3 Dark mode")
        see(state, "Solved")
        see(solve, disabled)
        goBack
        see(screen, list)
    }

    example("an address with no ticket") {
        open("/tickets/9")
        see(title, "#9 No such ticket")
        see(solve, disabled)
    }
}
