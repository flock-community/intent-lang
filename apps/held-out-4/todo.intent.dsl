app("Todo") {
    purpose("A small to-do list: add items, tick them off when done, delete them.")
    language(2)

    examplesStartAt("2026-09-24 09:00")

    choice("Person", Ann, Bob)
    choice("ItemFilter", AllItems("All"), OnlyOverdue("Overdue"))
    choice("DueChoice", NoDue("No date"), DueToday("Today"), DueTomorrow("Tomorrow"), DueInAWeek("In a week"))

    record("Quote") {
        has("id", Int)
        has("words", Text)
    }

    record("Subtask") {
        has("id", Int)
        has("label", Text)
        has("finished", Bool, false)
    }

    record("Item") {
        has("id", Int)
        has("title", Text)
        has("owner", Person, Ann)  // who added it; only they may delete it
        has("done", Bool, false)
        has("due", Maybe(Date), nothing)
        has("subtasks", List(Subtask), listOf())
        has("newSubtask", Text, "")  // what is typed into this item's "New subtask" field
    }

    state {
        stored("items", List(Item)) {
            columns(id, title, owner, due, subtasks)
            row(1, "Buy milk", Ann, date("2026-09-25"), listOf(recordOf(id = 1, label = "Oat milk"), recordOf(id = 2, label = "Whole milk")))
            row(2, "Call mum", Bob, nothing, listOf())
        }
        has("quotes", List(Quote)) {
            columns(id, words)
            row(1, "Small steps still move you forward.")
            row(2, "Done is better than perfect.")
            row(3, "Start where you are.")
        }
        stored("nextId", Int, 3)  // the id the next item gets: never one a deleted item had, so undoing a delete cannot clash
        has("quote", Maybe(Quote), nothing)
        has("draft", Text, "")
        has("lastDeleted", Maybe(Item), nothing)  // the item the last delete removed, until it is undone or a new item is added
        has("me", Person, Ann)  // who is using the list
        has("dueChoice", DueChoice, NoDue)
        has("filter", ItemFilter, AllItems)
    }

    derive {
        let("left", "the number of @items whose @done is false")
        let("overdue", "the @items whose @done is false and there is a @due and @due is before @today")
        let("shownItems", "@overdue when @filter is @OnlyOverdue, otherwise @items")
        let("chosenDue", Maybe(Date), "@today when @dueChoice is @DueToday; the day after @today when @dueChoice is @DueTomorrow; 7 days after @today when @dueChoice is @DueInAWeek; nothing when @dueChoice is @NoDue")
    }

    screen {
        heading("To do", as = title)
        select("me", "I am", as = segmented)
        section("motivation", as = row) {
            text("quoteText", is = "\"{@quote's @words, or \"Need a push? Ask for a quote.\" when there is none}\"")
            button("inspire", "Inspire me", as = link)
        }
        section("entry", as = toolbar) {
            field("draft", "New item")
            select("dueChoice", "Due", as = dropdown)
            button("add", "Add", as = primary) {
                enabledWhen("@draft is not blank")
            }
        }
        select("filter", as = chips)
        list("items", of = Item, is = "@shownItems") {
            look("On a phone-width screen (below 640px) each row is compact: tight padding, the tick box, title, due date and delete button on one line, the subtasks indented below in a smaller font.")
            checkbox("done") {
                visibleWhen("its @done is false")
            }
            text("doneMark", "Done", as = badge) {
                visibleWhen("its @done is true")
            }
            text("title")
            text("dueText", "due {its @due as a date}") {
                visibleWhen("there is a @due")
            }
            button("remove", "Delete", as = icon) {
                enabledWhen("its @done is false and its @owner is @me")
            }
            list("subtasks", of = Subtask) {
                checkbox("finished") {
                    visibleWhen("that item's @done is false")
                }
                text("label")
                button("removeSubtask", "Remove", as = icon) {
                    visibleWhen("that item's @done is false")
                }
            }
            field("newSubtask", "New subtask") {
                visibleWhen("its @done is false")
            }
            button("addSubtask", "Add subtask", as = secondary) {
                visibleWhen("its @done is false")
                enabledWhen("its @newSubtask is not blank")
            }
        }
        section("undoBar", as = banner) {
            visibleWhen("there is a @lastDeleted")
            text("undoNote", "Deleted \"{@lastDeleted's @title}\"")
            button("undoDelete", "Undo", as = link)
        }
        text("leftCount", "{left} left", as = caption)
    }

    on(click, add) {
        if("@draft is blank") {
            stop
        }
        step("add an @Item to the end of @items with @id = @nextId, @title = @draft, trimmed, @owner = @me, @due = @chosenDue")
        step("increase @nextId by 1")
        step("clear @draft")
        step("set @dueChoice to @NoDue")
        step("set @lastDeleted to nothing")
    }

    on(click, remove) {
        if("that item's @done is true") {
            stop
        }
        if("that item's @owner is not @me") {
            stop
        }
        step("set @lastDeleted to that item")
        step("remove that item from @items")
    }

    on(click, addSubtask) {
        if("that item's @done is true") {
            stop
        }
        if("that item's @newSubtask is blank") {
            stop
        }
        step("add a @Subtask to the end of that item's @subtasks with @id = the highest @id in that item's @subtasks + 1, or 1 when there is none, @label = that item's @newSubtask, trimmed")
        step("clear that item's @newSubtask")
    }

    on(click, removeSubtask) {
        if("that item's @done is true") {
            stop
        }
        step("remove that subtask from that item's @subtasks")
    }

    on(click, undoDelete) {
        if("there is no @lastDeleted") {
            stop
        }
        step("add @lastDeleted to @items at the place it had: before the first item whose @id is above @lastDeleted's @id, or at the end when there is none")
        step("set @lastDeleted to nothing")
    }

    on(click, inspire) {
        step("set @quote to a random one of @quotes")
    }

    rules {
        rule("only the @owner of an item may delete it")
    }

    always {
        rule("an @Item whose @done was true never changes")
    }

    example("adding an item") {
        type("Bread", into = draft)
        click(add)
        see(items, rows = 3)
        see(title, "Bread", row = 3)
        see(leftCount, "3 left")
        see(draft, "")
        see(add, disabled)
        see(dueText, hidden, row = 3)
    }

    example("adding an item due tomorrow") {
        type("Pay rent", into = draft)
        choose(DueTomorrow, in = dueChoice)
        click(add)
        see(title, "Pay rent", row = 3)
        see(dueText, "due 25 Sep 2026", row = 3)
        see(dueText, "due 25 Sep 2026", row = 1)
        see(dueText, hidden, row = 2)
        see(dueChoice, NoDue)
    }

    example("ticking an item off") {
        toggle(done, row = 1)
        see(done, hidden, row = 1)
        see(doneMark, "Done", row = 1)
        see(leftCount, "1 left")
    }

    example("a motivational quote") {
        see(quoteText, "Need a push? Ask for a quote.")
        steerRandom(pick, 2)
        click(inspire)
        see(quoteText, "Done is better than perfect.")
        steerRandom(pick, 3)
        click(inspire)
        see(quoteText, "Start where you are.")
    }

    example("only the overdue items") {
        wait(2d)
        choose(OnlyOverdue, in = filter)
        see(items, rows = 1)
        see(title, "Buy milk", row = 1)
        toggle(done, row = 1)
        see(items, rows = 0)
        choose(AllItems, in = filter)
        see(items, rows = 2)
    }

    example("due today is not overdue yet") {
        wait(1d)
        choose(OnlyOverdue, in = filter)
        see(items, rows = 0)
    }

    example("subtasks of the second item") {
        type("Ask about Sunday", into = newSubtask, row = 2)
        click(addSubtask, row = 2)
        see(subtasks, rows = 1, row = 2)
        see(label, "Ask about Sunday", row = 1, inRow = 2)
        see(newSubtask, "", row = 2)
        see(subtasks, rows = 2, row = 1)
        toggle(finished, row = 1, inRow = 2)
        see(finished, checked, row = 1, inRow = 2)
        see(finished, unchecked, row = 1, inRow = 1)
    }

    example("removing a subtask") {
        click(removeSubtask, row = "Oat milk", inRow = "Buy milk")
        see(subtasks, rows = 1, row = 1)
        see(label, "Whole milk", row = 1, inRow = 1)
    }

    example("a done item's subtasks stay as they are") {
        toggle(done, row = 1)
        see(finished, hidden, row = 1, inRow = 1)
        see(removeSubtask, hidden, row = 1, inRow = 1)
        see(newSubtask, hidden, row = 1)
        see(addSubtask, hidden, row = 1)
        see(subtasks, rows = 2, row = 1)
    }

    example("a done item stays as it is") {
        toggle(done, row = 2)
        see(doneMark, "Done", row = 2)
        see(remove, disabled, row = 2)
        see(items, rows = 2)
        see(title, "Call mum", row = 2)
        see(doneMark, hidden, row = 1)
    }

    example("only the owner may delete") {
        see(remove, disabled, row = 2)
        choose(Bob, in = me)
        see(remove, disabled, row = 1)
        see(remove, enabled, row = 2)
        type("Water plants", into = draft)
        click(add)
        see(remove, enabled, row = 3)
        choose(Ann, in = me)
        see(remove, disabled, row = 3)
    }

    example("deleting an item") {
        click(remove, row = "Buy milk")
        see(items, rows = 1)
        see(title, "Call mum", row = 1)
        see(leftCount, "1 left")
    }

    example("undo the last delete") {
        see(undoBar, hidden)
        click(remove, row = "Buy milk")
        see(items, rows = 1)
        see(undoNote, "Deleted \"Buy milk\"")
        click(undoDelete)
        see(items, rows = 2)
        see(title, "Buy milk", row = 1)
        see(subtasks, rows = 2, row = 1)
        see(dueText, "due 25 Sep 2026", row = 1)
        see(undoBar, hidden)
    }

    example("only the last delete is undone") {
        choose(Bob, in = me)
        type("Water plants", into = draft)
        click(add)
        click(remove, row = "Water plants")
        click(remove, row = "Call mum")
        see(undoNote, "Deleted \"Call mum\"")
        click(undoDelete)
        see(items, rows = 2)
        see(title, "Call mum", row = 2)
        see(undoBar, hidden)
    }

    example("adding an item ends the undo") {
        choose(Bob, in = me)
        click(remove, row = "Call mum")
        type("Water plants", into = draft)
        click(add)
        see(undoBar, hidden)
        see(items, rows = 2)
        see(title, "Water plants", row = 2)
    }

    example("a blank item is not added") {
        type("   ", into = draft)
        see(add, disabled)
        see(items, rows = 2)
    }
}
