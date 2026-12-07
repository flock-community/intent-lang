app("Nested") {
    purpose("Lists inside list rows: a task's checklist items. The good forms raise nothing; each mistake is named.")
    language(2)

    record("Item") {
        has("id", Int)
        has("label", Text)
        has("done", Bool, false)
        has("tag", Maybe(Text), nothing)
        has("other", Maybe(Text), nothing)
    }

    record("Tag") {
        has("id", Int)
        has("name", Text)
    }

    record("Task") {
        has("id", Int)
        has("title", Text)
        has("items", List(Item), listOf())
        has("tags", List(Tag), listOf())
        has("newItem", Text, "")
    }

    record("Part") {
        has("id", Int)
    }

    record("Line") {
        has("id", Int)
        has("parts", List(Part), listOf())
    }

    record("Order") {
        has("id", Int)
        has("lines", List(Line), listOf())  // expect: NOT_YET
    }

    record("Branch") {
        has("id", Int)
        has("children", List(Branch), listOf())  // expect: NOT_YET
    }

    state {
        stored("tasks", List(Task)) {
            columns(id, title, items)
            row(1, "Groceries", listOf(recordOf(id = 1, label = "Milk"), recordOf(id = 2, label = "Eggs", done = true)))
            row(2, "Taxes", listOf())
            row(3, "Garden", listOf(recordOf(id = 1, label = "Rake", colour = "red")))  // expect: UNKNOWN_NAME
            row(4, "Books", listOf(recordOf(id = "x", label = "Read")))  // expect: TYPE
            row(5, "Trip", listOf(recordOf(id = 1, label = "Tent"), recordOf(id = 1, label = "Map")))  // expect: DUPLICATE
        }
        has("toast", Text, "")
    }

    screen {
        list("tasks", of = Task, as = cards) {
            text("title")
            list("items", of = Item) {  // expect-not: NOT_YET
                checkbox("done")
                text("label")
                button("removeItem", "Remove", as = icon)
                button("remove", "Drop")
                select("tag", from = tags.name)  // expect-not: UNKNOWN_NAME
            }
            list("missing", of = Item) {  // expect: BAD_BINDING
                text("id")  // expect: SHADOWED
            }
            list("tags", of = Item) {  // expect: TYPE
                text("tagId", "{id}")
            }
            list("open", of = Item, is = "its @items whose @done is false") {  // expect-not: TYPE
                text("openLabel", "{label}")
                select("other", from = nowhere.name)  // expect: UNKNOWN_NAME
            }
            list("wrong", of = Item, is = "its @tags") {  // expect: TYPE
                text("wrongId", "{id}")
            }
            field("newItem", "New item")
            button("addItem", "Add")
            button("remove", "Remove task")  // expect: DUPLICATE
            text("left", "{the number of its @items whose @done is false} left")
        }
        text("total", "{the number of @tasks's @items} items")
    }

    on(click, removeItem) {
        step("remove that item from that task's @items")  // expect-not: NO_ROW
    }

    on(click, addItem) {
        if("that task's @newItem, trimmed, is blank") {
            stop
        }
        step("add an @Item to the end of that task's @items with @id = the highest @id in that task's @items + 1, or 1 when there is none, @label = that task's @newItem, trimmed")
        step("clear that task's @newItem")
    }

    on(click, remove) {  // expect: UNKNOWN_NAME
        step("remove that item from that task's @items")  // expect: NO_ROW
    }

    on(toggle, done) {
        if("every @done in that task's @items is true") {  // expect-not: NO_ROW
            step("set @toast to \"{that task's @title} is complete\"")
        }
    }

    example("items of a task") {
        see(label, "Milk", row = 1, inRow = 1)
        toggle(done, row = 2, inRow = 1)
        click(removeItem, row = "Milk", inRow = "Groceries")
        see(items, rows = 1, row = 1)
        type("Bread", into = newItem, row = 1)
        click(addItem, row = 1)
        see(label, "Bread", row = 2, of = items, inRow = 1, inOf = tasks)
        toggle(done, row = 1)  // expect: STEP
        click(addItem, row = 1, inRow = 1)  // expect: STEP
        click(removeItem, row = 1, of = tasks, inRow = 1, inOf = items)  // expect: STEP
        see(total, "3 items")
    }

    always {
        see(label, shown, every = items)
    }
}
