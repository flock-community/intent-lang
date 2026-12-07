app("Raffle") {
    purpose("Enter the prize draw by name and see your ticket code; every entry is listed, oldest first.")
    language(2)

    uses(raffle.raffleApi, as = raffle, only = listOf(listEntries, enter)) {
        testedWith("apps/api/raffle-api.intent.dsl")
    }

    state {
        has("draft", Text, "")
        has("entries", List(Entry), listOf())
        has("message", Maybe(Text), nothing)  // what the last entry gave, or why it was refused
    }

    screen {
        heading("Prize draw")
        field("draft", "Your name")
        button("enter", "Enter the draw", as = primary) {
            enabledWhen("@draft is not blank")
        }
        text("message") {
            visibleWhen("there is a @message")
        }
        list("entries", of = Entry, as = table) {
            text("name")
            text("code")
            text("day", "{its @enteredOn as a date}")
        }
    }

    on(start) {
        step("call @raffle.listEntries")
    }

    on(answer, of = raffle.listEntries) {
        if("its status is 200") {
            step("set @entries to its body")
        }
    }

    on(click, enter) {
        step("call @raffle.enter with @name = @draft")
    }

    on(answer, of = raffle.enter) {
        if("its status is 201") {
            step("set @message to \"Your ticket code is {its body's @code}\"")
            step("clear @draft")
            step("call @raffle.listEntries")
        }
        else {
            step("set @message to the error")
        }
    }

    example("the entries so far") {
        see(message, hidden)
        see(entries, rows = 1)
        see(name, "Ann", row = 1)
        see(code, "K7MQ2R", row = 1)
        see(day, "30 Sep 2026", row = 1)
        see(enter, disabled)
    }

    example("Bob enters and sees his code") {
        steerRandom(TicketCode, "M8TX3Q")
        type("Bob", into = draft)
        click(enter)
        see(message, "Your ticket code is M8TX3Q")
        see(draft, "")
        see(entries, rows = 2)
        see(code, "M8TX3Q", row = 2)
        see(day, "1 Oct 2026", row = 2)
    }

    example("a code someone holds is skipped") {
        steerRandom(TicketCode, "K7MQ2R", "Z2Y6FA")
        type("Cas", into = draft)
        click(enter)
        see(message, "Your ticket code is Z2Y6FA")
    }

    example("an entry the next day") {
        wait(1d)
        steerRandom(TicketCode, "W5RD9E")
        type("Dee", into = draft)
        click(enter)
        see(day, "2 Oct 2026", row = 2)
    }
}
