app("ScreenChecks") {
    purpose("Several screens: addresses, going to one, and examples that move between them.")
    language(2)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
    }

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject)
            row(1, "Printer on fire")
        }
    }

    screen("list", "/") {
        list("tickets", of = Ticket) {
            text("subject")
            button("open", "Open")
        }
        text("label", "List")
        button("maybe", "Maybe")
    }

    screen("help", "/help") {
        text("helpText", "Help")
    }

    screen("ticket", "/tickets/{id}") {
        path("id", Int)
        text("title", is = "the @subject of the ticket whose @id is @id, or '' when there is none")
        text("label", "Ticket")  // expect: DUPLICATE
        button("back", "Back")
    }

    screen("other", "/tickets/{ref}") {  // expect: DUPLICATE
        path("ref", Int)
        path("extra", Text)  // expect: UNKNOWN_NAME
        text("label", "1")  // expect: DUPLICATE
        text("label", "2")  // expect: DUPLICATE
        text("nothingHere", "x")
    }

    screen("day", "/day/{day}") {
        path("day", Date)
        text("dayLabel", is = "@day")
        text("label", "Day")  // expect: DUPLICATE
    }

    screen("flag", "/flag/{flag}") {
        path("flag", Bool)  // expect: NOT_YET
        text("label", "Flag")  // expect: DUPLICATE
        button("dayLabel", "Day")  // expect: DUPLICATE
    }

    on(click, maybe) {
        if("there is no ticket whose @id is 1") {
            step("go to @help")
        }
    }

    on(click, open) {
        step("go to @ticket with @id = the @id of that ticket")
    }

    on(click, back) {
        step("go to @ticket")  // expect: STEP
        step("go to @nowhere")  // expect: UNKNOWN_NAME
        step("go back to @list")  // expect: STEP
    }

    on(open, of = lost) {  // expect: UNKNOWN_NAME
        stop
    }

    example("to a ticket and back") {
        click(open, row = 1, of = tickets)
        see(title, "Printer on fire")
        goBack
        open("/tickets/1")
        see(path, "/tickets/1")
        see(path, "/tickets/x")  // expect: STEP
        see(path, "/nowhere")  // expect: STEP
        goBack
        see(title, "Printer on fire")  // expect: STEP
        open("/nowhere")  // expect: STEP
    }

    example("a conditional move leaves the screen unknown, not wrong") {
        click(maybe)
        see(maybe, enabled)
    }
}
