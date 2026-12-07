app("Board") {
    purpose("A tiny kanban board with three columns and at most three cards in progress.")
    language(2)
    choice("Column", Todo, Doing, Done)

    record("Card") {
        has("title", Text)
        has("column", Column)
    }

    state {
        has("cards", List(Card), listOf())
        has("draft", Text, "")
    }

    derive {
        let("full", "there are 3 @cards in @Doing")
    }

    screen {
        field("draft", "New card")
        button("add", "Add") {
            enabledWhen("@draft is not blank")
        }
        heading("To do")
        list("todo", of = Card, is = "the @cards in @Todo") {
            text("title")
            button("start", "Start") {
                enabledWhen("not @full")
            }
        }
        heading("Doing")
        list("doing", of = Card, is = "the @cards in @Doing") {
            text("doingTitle", is = "@title")
            button("back", "Back")
            button("finish", "Finish")
        }
        heading("Done")
        list("done", of = Card, is = "the @cards in @Done") {
            text("doneTitle", is = "@title")
            button("reopen", "Reopen") {
                enabledWhen("not @full")
            }
        }
        text("wip", "Doing {number of @cards in @Doing}/3")
    }

    on(click, add) {
        step("add a card with the @draft, trimmed, as @title to @Todo")
        step("clear @draft")
    }

    on(click, start) {
        step("move the card to @Doing")
    }

    on(click, back) {
        step("move the card back to @Todo")
    }

    on(click, finish) {
        step("move the card to @Done")
    }

    on(click, reopen) {
        step("move the card back to @Doing")
    }

    rules {
        rule("A moved card goes to the end of its new @column.")
    }

    always {
        see(doing, rows = atMost(3))
    }

    example("a card moves along") {
        type(" Write report ", into = draft)
        click(add)
        see(draft, "")
        see(todo, rows = 1)
        see(title, "Write report", row = 1, of = todo)
        see(wip, "Doing 0/3")
        click(start, row = 1)
        see(doing, rows = 1)
        see(wip, "Doing 1/3")
        click(finish, row = 1)
        see(doneTitle, "Write report", row = 1, of = done)
    }

    example("blank cards cannot be added") {
        see(add, disabled)
        type("  ", into = draft)
        see(add, disabled)
    }

    example("the limit") {
        type("A", into = draft)
        click(add)
        type("B", into = draft)
        click(add)
        type("C", into = draft)
        click(add)
        type("D", into = draft)
        click(add)
        click(start, row = "A")
        click(start, row = "B")
        click(start, row = "C")
        see(wip, "Doing 3/3")
        see(start, disabled, row = "D")
        click(finish, row = "A")
        see(start, enabled, row = "D")
        click(start, row = "D")
        see(reopen, disabled, row = "A")
    }

    example("moved cards go to the end") {
        type("A", into = draft)
        click(add)
        type("B", into = draft)
        click(add)
        click(start, row = "A")
        click(start, row = "B")
        click(back, row = "A")
        see(todo, rows = 1)
        type("C", into = draft)
        click(add)
        see(title, "A", row = 1, of = todo)
        see(title, "C", row = 2, of = todo)
        click(back, row = "B")
        see(title, "B", row = 3, of = todo)
    }
}
