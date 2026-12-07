app("Checklists") {
    purpose("Tasks, each with its own checklist: add, tick off and remove items inside a task.")
    purpose("Each task says how many of its items are left, and when all are done.")
    language(2)
    record("Item") {
        has("id", Int)
        has("label", Text)
        has("done", Bool, false)
    }

    record("Task") {
        has("id", Int)
        has("title", Text)
        has("items", List(Item), listOf())
        has("newItem", Text, "")  // what is typed into this task's "New item" field
    }

    state {
        stored("tasks", List(Task)) {
            columns(id, title, items)
            row(1, "Groceries", listOf(recordOf(id = 1, label = "Milk"), recordOf(id = 2, label = "Eggs", done = true)))
            row(2, "Taxes", listOf())
        }
        has("toast", Text, "")
    }

    screen {
        heading("Checklists")
        list("tasks", of = Task, as = cards) {
            text("title")
            list("items", of = Item) {
                checkbox("done")
                text("label")
                button("removeItem", "Remove", as = icon)
            }
            field("newItem", "New item")
            button("addItem", "Add")
            text("left", "{the number of its @items whose @done is false} left")
        }
        text("toast") {
            visibleWhen("@toast is not blank")
        }
    }

    on(click, addItem) {
        if("that task's @newItem, trimmed, is blank") {
            stop
        }
        step("add an @Item to the end of that task's @items with @id = the highest @id in that task's @items + 1, or 1 when there is none, @label = that task's @newItem, trimmed")
        step("clear that task's @newItem")
    }

    on(click, removeItem) {
        step("remove that item from that task's @items")
    }

    on(toggle, done) {
        if("every @done in that task's @items is true") {
            step("set @toast to \"{that task's @title} is complete\"")
        }
        else {
            step("clear @toast")
        }
    }

    always {
        see(label, shown, every = items)
        rule("every @label in @tasks's @items is not blank")
    }

    example("a task's items") {
        see(tasks, rows = 2)
        see(items, rows = 2, row = 1)
        see(label, "Milk", row = 1, inRow = 1)
        see(done, checked, row = 2, inRow = 1)
        see(left, "1 left", row = 1)
        see(items, rows = 0, row = 2)
        see(left, "0 left", row = 2)
    }

    example("adding an item to one task") {
        type("Bread", into = newItem, row = 1)
        click(addItem, row = 1)
        see(items, rows = 3, row = 1)
        see(label, "Bread", row = 3, inRow = 1)
        see(newItem, "", row = 1)
        see(left, "2 left", row = 1)
        see(items, rows = 0, row = 2)
    }

    example("a blank item is not added") {
        type("   ", into = newItem, row = 2)
        click(addItem, row = 2)
        see(items, rows = 0, row = 2)
        type("File the return", into = newItem, row = 2)
        click(addItem, row = 2)
        see(label, "File the return", row = 1, inRow = 2)
        see(items, rows = 2, row = 1)
    }

    example("removing an item by what it shows") {
        click(removeItem, row = "Milk", inRow = "Groceries")
        see(items, rows = 1, row = 1)
        see(label, "Eggs", row = 1, inRow = 1)
        see(left, "0 left", row = 1)
    }

    example("ticking off the last item") {
        toggle(done, row = 1, inRow = 1)
        see(done, checked, row = 1, inRow = 1)
        see(left, "0 left", row = 1)
        see(toast, "Groceries is complete")
        toggle(done, row = 1, inRow = 1)
        see(left, "1 left", row = 1)
        see(toast, hidden)
    }

    example("new ids count per task") {
        type("Receipts", into = newItem, row = 2)
        click(addItem, row = 2)
        type("Milk", into = newItem, row = 1)
        click(addItem, row = 1)
        see(label, "Milk", row = 3, inRow = 1)
        see(items, rows = 1, row = 2)
        click(removeItem, row = 3, inRow = 1)
        see(items, rows = 2, row = 1)
        see(label, "Receipts", row = 1, inRow = 2)
        click(removeItem, row = 1, inRow = 2)
        see(items, rows = 0, row = 2)
        see(items, rows = 2, row = 1)
    }

    example("items survive a restart") {
        type("Bread", into = newItem, row = 1)
        click(addItem, row = 1)
        toggle(done, row = 1, inRow = 1)
        restart
        see(items, rows = 3, row = 1)
        see(done, checked, row = 1, inRow = 1)
        see(label, "Bread", row = 3, inRow = 1)
    }
}
