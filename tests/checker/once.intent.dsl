app("Once") {
    purpose("Each mistake is said once, however often it is repeated on its line (v72).")
    language(2)

    choice("Status", Open, Closed, Open, Open)  // expect: DUPLICATE

    record("Item") {
        has("id", Int)
    }

    record("Task") {
        has("id", Int)
        has("note", Text, "")
        has("items", List(Item), listOf())
    }

    state {
        has("count", Int, 0)
        has("draft", Text, "")
        has("status", Status, Open)
        has("tasks", List(Task)) {
            columns(id, items)
            row(1, listOf(recordOf(id = 1, label = "Milk"), recordOf(id = 2, label = "Eggs")))  // expect: UNKNOWN_NAME
        }
    }

    screen {
        text("shown", is = "@count")
        text("card", "{@missingToo}") {  // expect: UNKNOWN_NAME
            visibleWhen("there is a @missingToo")
        }
        button("add", "Add")
        button("copy", "Copy")
    }

    on(click, add) {
        step("set @count to @missing plus @missing")  // expect: UNKNOWN_NAME
    }

    on(click, copy) {
        step("set @draft to that task's @note and that task's @note")  // expect: NO_ROW
    }

    example("adding") {
        click(add)
        see(shown, "0")
    }
}
