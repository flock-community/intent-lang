app("RowAssign") {
    purpose("Assign a task to a person: a select whose options come from a list, inside the row.")
    language(2)
    design {
        look("A calm, modern list. White surfaces on a light neutral background, one brand color, muted secondary text.")
        color(brand, indigo)
        color(neutral, slate)
        font(sans)
        radius(large)
    }

    record("Person") {
        has("id", Int)
        has("name", Text)
    }

    record("Task") {
        has("id", Int)
        has("title", Text)
        has("assignee", Maybe(Text))
    }

    state {
        has("people", List(Person)) {
            columns(id, name)
            row(1, "Sam")
            row(2, "Alex")
        }
        has("tasks", List(Task)) {
            columns(id, title, assignee)
            row(1, "Write", "Sam")
            row(2, "Read", "Sam")
        }
    }

    screen {
        heading("Tasks")
        list("tasks", of = Task, as = table) {
            text("title")
            select("assignee", from = people.name)
        }
    }

    example("assigning a task") {
        see(assignee, "Sam", row = 1)
        see(title, "Write", row = 1)
        choose("Alex", in = assignee, row = 1)
        see(assignee, "Alex", row = 1)
        see(assignee, "Sam", row = 2)
    }
}
