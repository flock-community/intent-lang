app("NoRowChecks") {
    purpose("`that ticket` and `its` need a row introduced before them: the clicked row, a loop row, a lookup, a new record.")
    language(2)

    record("Ticket") {
        has("id", Int)
        has("title", Text)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("draft", Text, "")
        has("chosen", Int, 0)
    }

    derive {
        let("firstTitle", "the @title of that ticket")  // expect: NO_ROW
    }

    screen {
        list("tickets", of = Ticket) {
            text("title")
            button("pick", "Pick")
        }
        text("hint", "Its title shows here.")
        button("a", "A")
        button("b", "B")
    }

    on(click, pick) {
        step("set @chosen to the @id of that ticket")
    }

    on(click, a) {
        if("no ticket has the @id @chosen") {
            stop
        }
        step("set @draft to the @title of that ticket")
        forEach("t", in = tickets) {
            step("set @draft to the @title of that ticket")
        }
        step("add a @Ticket to the end of @tickets with @id = 9 and @title = 'New'")
        step("set @draft to the @title of the new ticket")
    }

    on(click, b) {
        step("set @draft to the @title of that ticket")  // expect: NO_ROW
        step("set @draft to its @title")  // expect: NO_ROW
    }
}
