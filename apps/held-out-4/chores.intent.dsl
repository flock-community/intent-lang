app("Chores") {
    purpose("The household's chores on one screen: whose turn it is, what is overdue, each chore's checklist, and who did what when.")
    purpose("Only the person a chore is assigned to can tick its checklist and mark it done; the service refuses everyone else, and the screen shows why.")
    language(2)

    uses(home.choresApi, as = chores, only = listOf(me, listChores, listHistory, markDone, tickItem, pickSomeone, choreDone, choreChanged)) {
        testedWith("apps/held-out-4/chores-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, apiKey)
        }
    }

    examplesStartAt("2026-09-24 09:00")

    design {
        look("A calm family planner: warm light background, white cards, friendly rounded corners.")
        color(brand, teal)
        color(neutral, stone)
        color(danger, rose)
        radius(large)
        density(comfortable)
    }

    choice("ChoreFilter", AllChores("All"), OverdueOnly("Overdue"), MineOnly("Mine"), UnassignedOnly("Unassigned"))

    state {
        has("keyDraft", Text, "")
        stored("apiKey", Text, "")  // the key of the person signed in on this device
        has("me", Maybe(Text), nothing)  // who the service says the key belongs to
        has("rows", List(Chore), listOf())  // the chores, as the service lists them: earliest due first
        has("history", List(Completion), listOf())  // who did what when, newest first
        has("filter", ChoreFilter, AllChores)
        has("problem", Maybe(Text), nothing)  // the last refusal or failure, as the service worded it
    }

    derive {
        let("overdue", "the @rows whose @due is before @today")
        let("mine", "the @rows whose @assignee is @me")
        let("unassigned", "the @rows whose @assignee is nothing")
        let("shown", "@overdue when @filter is @OverdueOnly; @mine when @filter is @MineOnly; @unassigned when @filter is @UnassignedOnly; @rows when @filter is @AllChores")
    }

    screen {
        section("top", as = header) {
            heading("Chores", as = title)
            text("whoami", "Signed in as {@me}") {
                visibleWhen("there is a @me")
            }
            button("signOut", "Sign out", as = ghost) {
                visibleWhen("there is a @me")
            }
        }
        section("signIn", as = card) {
            visibleWhen("there is no @me")
            field("keyDraft", "Your key", as = password)
            button("signInButton", "Sign in", as = primary) {
                enabledWhen("@keyDraft is not blank")
            }
        }
        text("problem", as = alert) {
            visibleWhen("there is a @problem")
        }
        section("board", as = main) {
            visibleWhen("there is a @me")
            text("overdueCount", "{the number of @overdue} overdue", as = badge)
            select("filter", as = tabs)
            list("shown", of = Chore, as = cards) {
                text("title")
                text("due", is = "'Overdue since {its @due as a date}' when its @due is before @today; 'Due today' when its @due is @today, otherwise 'Due {its @due as a date}'", as = badge)
                text("turn", is = "\"Turn: {its @assignee, or \"nobody yet\" when there is none}\"")
                text("next", "Next: {the next in turn after its @assignee in its @rotation}") {
                    visibleWhen("there is an @assignee")
                }
                list("items", of = Item) {
                    text("mark", is = "'✓' when its @done is true, otherwise '○'")
                    text("label")
                    button("tick", "Tick", as = ghost)
                }
                button("pick", "Pick someone at random", as = secondary) {
                    visibleWhen("there is no @assignee")
                }
                button("done", "Done", as = primary) {
                    visibleWhen("there is an @assignee")
                }
            }
            section("log", as = card) {
                heading("History", as = subtitle)
                list("history", of = Completion, as = timeline) {
                    text("entry", "{who} did {title}")
                    text("doneAt", "{its @at as a moment}", as = caption)
                }
            }
        }
    }

    on(start) {
        if("@apiKey is blank") {
            stop
        }
        step("call @chores.me")
        step("call @chores.listChores")
        step("call @chores.listHistory")
    }

    on(click, signInButton) {
        if("@keyDraft is blank") {
            stop
        }
        step("set @apiKey to @keyDraft, trimmed")
        step("clear @keyDraft")
        step("set @problem to nothing")
        step("call @chores.me")
        step("call @chores.listChores")
        step("call @chores.listHistory")
    }

    on(click, signOut) {
        step("set @apiKey to ''")
        step("set @me to nothing")
        step("set @rows to []")
        step("set @history to []")
        step("set @problem to nothing")
        step("set @filter to @AllChores")
    }

    on(answer, of = chores.me) {
        if("its status is 200") {
            step("set @me to its body's @who")
        }
        else {
            step("set @me to nothing")
            step("set @problem to the error")
        }
    }

    on(answer, of = chores.listChores) {
        if("its status is 200") {
            step("set @rows to its body")
        }
        else {
            step("set @rows to []")
            step("set @problem to the error")
        }
    }

    on(answer, of = chores.listHistory) {
        if("its status is 200") {
            step("set @history to its body")
        }
        else {
            step("set @history to []")
            step("set @problem to the error")
        }
    }

    on(click, done) {
        step("set @problem to nothing")
        step("call @chores.markDone with @id = that chore's @id")
    }

    on(answer, of = chores.markDone) {
        if("its status is 200") {
            step("set @problem to nothing")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(click, tick) {
        step("set @problem to nothing")
        step("call @chores.tickItem with @id = that chore's @id and @item = that item's @id")
    }

    on(answer, of = chores.tickItem) {
        if("its status is 200") {
            step("set @problem to nothing")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(click, pick) {
        step("set @problem to nothing")
        step("call @chores.pickSomeone with @id = that chore's @id")
    }

    on(answer, of = chores.pickSomeone) {
        if("its status is 200") {
            step("set @problem to nothing")
        }
        else {
            step("set @problem to the error")
        }
    }

    // The service announces every change to everyone in the household; the lists are reloaded here, in one place.
    on(event, of = chores.choreDone) {
        step("call @chores.listHistory")
    }

    on(event, of = chores.choreChanged) {
        step("call @chores.listChores")
    }

    rules {
        rule("The next in turn after a person is the one after them in the chore's @rotation; after the last one it is the first one again.")
    }

    always {
        rule("no two @rows have the same @id")
        rule("no @Completion in @history has an @at after @now")
        see(overdueCount, atLeast(0))
    }

    // --- signing in ---
    example("before signing in, nothing is shown") {
        see(signInButton, disabled)
        see(board, hidden)
        see(whoami, hidden)
        see(problem, hidden)
    }

    example("signing in shows the chores, earliest due first") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        see(whoami, "Signed in as Ann")
        see(problem, hidden)
        see(shown, rows = 5)
        see(title, "Hoover", row = 1)
        see(due, "Overdue since 20 Sep 2026", row = 1)
        see(title, "Dishes", row = 2)
        see(due, "Overdue since 23 Sep 2026", row = 2)
        see(title, "Bins out", row = 3)
        see(due, "Due today", row = 3)
        see(title, "Bathroom", row = 4)
        see(due, "Due 26 Sep 2026", row = 4)
        see(title, "Windows", row = 5)
        see(turn, "Turn: nobody yet", row = 5)
        see(next, hidden, row = 5)
        see(done, hidden, row = 5)
        see(pick, shown, row = 5)
        see(turn, "Turn: Ann", row = 2)
        see(next, "Next: Ben", row = 2)
        see(next, "Next: Ann", row = 3)
        see(overdueCount, "2 overdue")
        see(items, rows = 3, row = 4)
        see(mark, "✓", row = 3, inRow = 4)
        see(mark, "○", row = 1, inRow = 4)
        see(label, "Sink", row = 1, inRow = 4)
        see(history, rows = 2)
        see(entry, "Cas did Dishes", row = 1)
        see(doneAt, "22 Sep 2026 20:00", row = 1)
        snapshot("the board")
    }

    example("a wrong key") {
        type("nope", into = keyDraft)
        click(signInButton)
        see(problem, shown)
        see(whoami, hidden)
        see(board, hidden)
    }

    example("a key of someone outside the household") {
        type("k-dee-4444", into = keyDraft)
        click(signInButton)
        see(problem, "Not allowed")
        see(whoami, hidden)
        see(board, hidden)
    }

    example("still signed in after a restart, with the filter back to all") {
        type("k-ben-2222", into = keyDraft)
        click(signInButton)
        choose(OverdueOnly, in = filter)
        see(shown, rows = 2)
        restart
        see(whoami, "Signed in as Ben")
        see(filter, AllChores)
        see(shown, rows = 5)
    }

    example("signing out") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        click(signOut)
        see(whoami, hidden)
        see(board, hidden)
        see(signInButton, disabled)
    }

    // --- overdue ---
    example("the overdue filter") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        choose(OverdueOnly, in = filter)
        see(shown, rows = 2)
        see(title, "Hoover", row = 1)
        see(title, "Dishes", row = 2)
    }

    example("a day later, today's chore is overdue too") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        wait(1d)
        see(overdueCount, "3 overdue")
        see(due, "Overdue since 24 Sep 2026", row = 3)
        see(due, "Due 26 Sep 2026", row = 4)
    }

    example("mine and unassigned") {
        type("k-ben-2222", into = keyDraft)
        click(signInButton)
        choose(MineOnly, in = filter)
        see(shown, rows = 2)
        see(title, "Hoover", row = 1)
        see(title, "Bathroom", row = 2)
        choose(UnassignedOnly, in = filter)
        see(shown, rows = 1)
        see(title, "Windows", row = 1)
    }

    // --- done, only by the assignee ---
    example("the assignee marks a chore done and it passes to the next in turn") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        click(done, row = "Dishes")
        see(problem, hidden)
        see(history, rows = 3)
        see(entry, "Ann did Dishes", row = 1)
        see(doneAt, "24 Sep 2026 09:00", row = 1)
        see(title, "Dishes", row = 3)
        see(turn, "Turn: Ben", row = 3)
        see(next, "Next: Cas", row = 3)
        see(due, "Due 25 Sep 2026", row = 3)
        see(overdueCount, "1 overdue")
    }

    example("someone else cannot mark it done") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        click(done, row = "Hoover")
        see(problem, "Only the person this chore is assigned to can mark it done")
        see(history, rows = 2)
        see(turn, "Turn: Ben", row = 1)
    }

    example("another person's done chore arrives") {
        type("k-ann-1111", into = keyDraft)
        click(signInButton)
        call(chores.markDone, as("Ben"), id = 5)
        see(history, rows = 3)
        see(entry, "Ben did Hoover", row = 1)
        see(title, "Hoover", row = 4)
        see(turn, "Turn: Ann", row = 4)
        see(due, "Due 27 Sep 2026", row = 4)
    }

    // --- the checklist ---
    example("every checklist item is ticked before the chore is done") {
        type("k-ben-2222", into = keyDraft)
        click(signInButton)
        click(done, row = "Bathroom")
        see(problem, "Tick every checklist item first")
        click(tick, row = "Sink", inRow = "Bathroom")
        see(problem, hidden)
        see(mark, "✓", row = 1, inRow = 4)
        click(tick, row = "Mirror", inRow = "Bathroom")
        click(done, row = "Bathroom")
        see(problem, hidden)
        see(history, rows = 3)
        see(entry, "Ben did Bathroom", row = 1)
        see(title, "Bathroom", row = 5)
        see(turn, "Turn: Cas", row = 5)
        see(due, "Due 1 Oct 2026", row = 5)
        see(mark, "○", row = 1, inRow = 5)
        see(mark, "○", row = 3, inRow = 5)
    }

    example("only the assignee ticks the checklist") {
        type("k-cas-3333", into = keyDraft)
        click(signInButton)
        click(tick, row = "Sink", inRow = "Bathroom")
        see(problem, "Only the person this chore is assigned to can tick its checklist")
        see(mark, "○", row = 1, inRow = 4)
    }

    // --- a random pick ---
    example("a random pick for an unassigned chore") {
        type("k-cas-3333", into = keyDraft)
        click(signInButton)
        choose(UnassignedOnly, in = filter)
        click(pick, row = "Windows")
        see(problem, hidden)
        see(shown, rows = 0)
        choose(AllChores, in = filter)
        see(title, "Windows", row = 5)
        see(turn, shown, row = 5)
        see(pick, hidden, row = 5)
        see(done, shown, row = 5)
    }
}
