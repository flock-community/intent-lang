app("Inner") {
    purpose("v73: a key unique within its row is drawn not among that row's keys.")
    language(2)

    refined("Code", Text, count = 4, alphabet = "digits")

    record("Item") {
        key("code", Code)
        has("label", Text)
    }

    record("Task") {
        has("id", Int)
        has("items", List(Item), listOf())
    }

    state {
        has("tasks", List(Task)) {
            columns(id, items)
            row(1, listOf())
        }
    }

    screen {
        list("tasks", of = Task) {
            list("items", of = Item) {
                text("label")
            }
            button("addItem", "Add")
            button("addBare", "Add bare")
        }
    }

    on(click, addItem) {
        step("add an @Item to the end of that task's @items with @code = a random @Code not among that task's @items's @code, or '0000' when there is none, @label = 'x'")
    }

    on(click, addBare) {
        step("add an @Item to the end of that task's @items with @code = a random @Code, @label = 'y'")  // expect: COLLISION
    }
}
