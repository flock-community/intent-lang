app("HolesScreen") {
    purpose("Every template hole on a screen is typed and nothing-safe.")
    language(2)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("assignee", Maybe(Text), nothing)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("note", Maybe(Text), nothing)
        has("last", Text, "")
    }

    derive {
        let("summary", "'Note: {@note}'")  // expect: NOTHING
        let("safe", "\"Note: {@note, or \"none\" when there is none}\"")  // expect-not: NOTHING
    }

    screen {
        text("header", "Last note: {@note}")  // expect: NOTHING
        text("ok", is = "\"Last note: {@note, or \"none\" when there is none}\"")  // expect-not: NOTHING
        section("noted") {
            visibleWhen("there is a @note")
            text("only", "Note: {@note}")  // expect-not: NOTHING
        }
        button("add", "Add")
        list("rows", of = Ticket, is = "@tickets") {
            text("line", "{@subject} for {@assignee}")  // expect: NOTHING
            text("fine", is = "\"{@subject} for {@assignee, or \"nobody\" when there is none}\"")  // expect-not: NOTHING
        }
    }

    on(click, add) {
        step("set @last to 'note {@note}'")  // expect: NOTHING
        if("there is a @note") {
            step("set @last to 'note {@note}'")  // expect-not: NOTHING
        }
    }

    example("empty") {
        see(ok, "Last note: none")
        see(noted, hidden)
        see(rows, rows = 0)
    }
}
