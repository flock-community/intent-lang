app("References") {
    purpose("A comment thread: each comment refers to a ticket by key, and the reference is checked against the ticket's key. The open ticket is a reference too: it is followed to show the ticket, and says so when the ticket was removed.")
    language(2)
    design {
        look("A calm, modern admin. White surfaces on a light neutral background, one brand color, muted secondary text.")
        color(brand, indigo)
        color(neutral, slate)
        font(sans)
        radius(large)
    }

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
    }

    record("Comment") {
        has("ticket", ref(Ticket))
        has("body", Text)
    }

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject)
            row(1, "Cannot log in")
            row(2, "Wrong VAT on the invoice")
        }
        has("comments", List(Comment)) {
            columns(ticket, body)
            row(1, "Looking into the reset flow.")
            row(2, "Corrected and re-sent.")
        }
        has("chosen", Maybe(ref(Ticket)), nothing)
    }

    derive {
        let("thread", "the @comments whose @ticket is @chosen, in their order")
    }

    screen {
        section("list", as = card) {
            heading("Tickets")
            list("tickets", of = Ticket, as = table) {
                text("subject")
                button("open", "Open")
                button("remove", "Remove")
            }
        }
        section("detail", as = card) {
            visibleWhen("there is a @chosen")
            text("title", is = "@chosen's @subject, or '(removed)' when there is none")
            text("meta", "Ticket #{@chosen}")
            list("thread", of = Comment, as = timeline) {
                text("body")
            }
            text("emptyThread", "No comments yet.") {
                visibleWhen("@thread is empty")
            }
        }
    }

    on(click, open) {
        step("set @chosen to the @id of that ticket")
    }

    on(click, remove) {
        step("remove that ticket from @tickets")
    }

    example("open the first ticket") {
        see(tickets, rows = 2)
        see(subject, "Cannot log in", row = 1)
        see(detail, hidden)
        click(open, row = "Cannot log in")
        see(title, "Cannot log in")
        see(meta, "Ticket #1")
        see(thread, rows = 1)
        see(body, "Looking into the reset flow.", row = 1)
        see(emptyThread, hidden)
    }

    example("open the second ticket") {
        click(open, row = "Wrong VAT on the invoice")
        see(title, "Wrong VAT on the invoice")
        see(thread, rows = 1)
        see(body, "Corrected and re-sent.", row = 1)
    }

    example("the open ticket is removed") {
        click(open, row = "Cannot log in")
        see(title, "Cannot log in")
        click(remove, row = "Cannot log in")
        see(tickets, rows = 1)
        see(detail, shown)
        see(title, "(removed)")
        see(meta, "Ticket #1")
        see(thread, rows = 1)
        see(body, "Looking into the reset flow.", row = 1)
    }

    example("another ticket is removed") {
        click(open, row = "Wrong VAT on the invoice")
        click(remove, row = "Cannot log in")
        see(title, "Wrong VAT on the invoice")
        see(meta, "Ticket #2")
        see(thread, rows = 1)
    }
}
