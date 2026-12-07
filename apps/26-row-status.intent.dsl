app("RowStatus") {
    purpose("Change a row's status with a select inside the row.")
    language(2)
    design {
        look("A calm, modern list. White surfaces on a light neutral background, one brand color, muted secondary text.")
        color(brand, indigo)
        color(neutral, slate)
        font(sans)
        radius(large)
    }

    choice("Status", Open, Done)

    record("Task") {
        has("id", Int)
        has("title", Text)
        has("status", Status)
    }

    state {
        has("tasks", List(Task)) {
            columns(id, title, status)
            row(1, "Write", Open)
            row(2, "Read", Done)
        }
    }

    screen {
        heading("Tasks")
        list("tasks", of = Task, as = table) {
            text("title")
            select("status")
        }
        text("open", "{number of @tasks that are @Open} open")
    }

    example("changing a row's status") {
        see(open, "1 open")
        see(tasks, rows = 2)
        see(title, "Write", row = 1)
        choose(Done, in = status, row = 1)
        see(open, "0 open")
    }

    example("the other row is untouched") {
        choose(Open, in = status, row = 2)
        see(open, "2 open")
    }
}
