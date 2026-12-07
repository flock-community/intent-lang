app("TicketsDemo") {
    purpose("Proves support.tickets: its records, choices and badges.")
    language(2)

    import(support.tickets)

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject, customer, priority, status, assignee)
            row(1, "Cannot log in", "Ann", Urgent, Open, nothing)
            row(2, "Wrong invoice", "Ben", Low, Solved, "Sam")
        }
    }

    screen {
        list("tickets", of = Ticket) {
            text("subject")
            text("priority", as = PriorityBadge)
            text("status", as = StatusBadge)
        }
    }

    example("tickets with their badges") {
        see(tickets, rows = 2)
        see(subject, "Cannot log in", row = 1)
        see(priority, "Urgent", row = 1)
        see(status, "Solved", row = 2)
    }
}
