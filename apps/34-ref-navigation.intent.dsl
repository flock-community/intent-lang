app("RefNavigation") {
    purpose("A comment feed: each comment follows its reference to the ticket it is about, and still reads well when that ticket is removed.")
    language(2)
    design {
        look("A calm, modern admin. White surfaces on a light neutral background, one brand color, muted secondary text.")
        color(brand, indigo)
        color(neutral, slate)
        font(sans)
        radius(large)
    }

    choice("Status", Open, Closed)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("status", Status)
    }

    record("Comment") {
        has("id", Int)
        has("ticket", ref(Ticket))
        has("body", Text)
    }

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject, status)
            row(1, "Cannot log in", Open)
            row(2, "Wrong VAT on the invoice", Open)
        }
        has("comments", List(Comment)) {
            columns(id, ticket, body)
            row(1, 1, "Looking into the reset flow.")
            row(2, 2, "Corrected and re-sent.")
            row(3, 1, "The reset link works again.")
        }
        has("chosen", Maybe(ref(Ticket)), nothing)
    }

    derive {
        let("onOpen", "the @comments whose @ticket's @status is @Open")
    }

    screen {
        section("board", as = card) {
            heading("Tickets")
            list("tickets", of = Ticket, as = table) {
                text("subject")
                text("status")
                button("removeTicket", "Remove")
            }
        }
        section("feed", as = card) {
            heading("Comments")
            text("openCount", "{the number of @onOpen} on open tickets")
            list("comments", of = Comment, as = timeline) {
                text("body")
                text("about", is = "\"on {its @ticket's @subject, or \"a removed ticket\" when there is none}\"")
                button("openTicket", "Open ticket") {
                    enabledWhen("its @ticket exists")
                }
                button("closeTicket", "Close ticket") {
                    enabledWhen("its @ticket exists")
                }
            }
        }
        section("detail", as = card) {
            visibleWhen("there is a @chosen")
            text("chosenSubject", is = "@chosen's @subject, or '(removed)' when there is none")
        }
    }

    on(click, openTicket) {
        step("set @chosen to that comment's @ticket")
    }

    on(click, closeTicket) {
        if("that comment's @ticket does not exist") {
            stop
        }
        step("set the @status of that ticket to @Closed")
    }

    on(click, removeTicket) {
        step("remove that ticket from @tickets")
    }

    example("comments show their ticket") {
        see(comments, rows = 3)
        see(subject, "Cannot log in", row = 1)
        see(body, "Looking into the reset flow.", row = 1)
        see(about, "on Cannot log in", row = 1)
        see(about, "on Wrong VAT on the invoice", row = 2)
        see(openCount, "3 on open tickets")
        see(openTicket, enabled, row = 1)
        see(detail, hidden)
    }

    example("closing a ticket from a comment") {
        click(closeTicket, row = 2)
        see(status, "Closed", row = 2, of = tickets)
        see(openCount, "2 on open tickets")
        see(about, "on Wrong VAT on the invoice", row = 2)
    }

    example("a comment on a removed ticket") {
        click(removeTicket, row = "Cannot log in")
        see(tickets, rows = 1)
        see(comments, rows = 3)
        see(about, "on a removed ticket", row = 1)
        see(about, "on a removed ticket", row = 3)
        see(openTicket, disabled, row = 1)
        see(closeTicket, disabled, row = 1)
        see(openTicket, enabled, row = 2)
        see(openCount, "1 on open tickets")
    }

    example("the open ticket is removed") {
        click(openTicket, row = 3)
        see(chosenSubject, "Cannot log in")
        click(removeTicket, row = "Cannot log in")
        see(detail, shown)
        see(chosenSubject, "(removed)")
    }
}
