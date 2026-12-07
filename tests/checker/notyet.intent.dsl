app("NotYet") {
    purpose("Constructs the language does not have yet are NOT_YET; wire names for a choice are all or none, and each is used once.")
    language(2)

    choice("Level", Info(wire = "info"), Urgent(wire = "urgent"))  // expect-not: SYNTAX  # expect-not: DUPLICATE
    choice("Half", Low(wire = "low"), High)  // expect: SYNTAX
    choice("Clash", One(wire = "x"), Two(wire = "x"))  // expect: DUPLICATE
    choice("Stacked",  // expect: DUPLICATE
        Up(wire = "up"),
        Down(wire = "up")
    )

    component("Counter") {  // expect: UNUSED
        state {
            has("value", Int, 0)
        }
        screen {
            text("shown", "{@value}")
        }
        example("counts") {  // expect-not: NOT_YET
            see(shown, "0")
        }
    }

    record("Habit") {
        has("id", Int)
        has("name", Text)
        has("days", List(Day), listOf())
    }

    record("Day") {
        has("habit", Int)
        has("day", Int)
    }

    state {
        has("habits", List(Habit)) {
            columns(id, name)
            row(1, "Walk")
            row(2, listOf(1, 2))  // expect: BAD_BINDING
        }
        has("days", List(Day), listOf())
    }

    screen {
        list("habits", of = Habit) {
            text("name")
            list("days", of = Day) {  // expect-not: NOT_YET
                text("day")
                list("more", of = Day) {  // expect: NOT_YET
                    text("habit")
                }
            }
        }
        list("week", of = Day, is = "@days") {  // expect-not: NOT_YET
            text("weekDay", "{day}")
        }
        list("sheet", of = Habit, is = "@habits", as = table) {
            text("habitName", "{name}")
            list("cells", of = Day, is = "@days", as = table) {  // expect: NOT_YET
                text("cell", "{day}")
            }
        }
    }

    example("walks") {
        see(name, "Walk", row = 1)
        see(week, rows = 0)
    }
}
