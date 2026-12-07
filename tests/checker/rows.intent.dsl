app("RowChecks") {
    purpose("A select inside a list row chooses among the values of the row item's field.")
    language(2)

    choice("Status", Open, Done)
    choice("Color", Red, Banana)

    record("Task") {
        has("id", Int)
        has("status", Status)
    }

    state {
        has("status", Color, Red)
        has("tasks", List(Task)) {
            columns(id, status)
            row(1, Open)
        }
    }

    screen {
        list("tasks", of = Task) {
            select("status")
        }
    }

    example("choosing in a row") {
        choose(Done, in = status, row = 1)
        choose(Banana, in = status, row = 1)  // expect: UNKNOWN_NAME
    }
}
