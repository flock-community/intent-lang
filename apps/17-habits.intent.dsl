app("Habits") {
    purpose("Small daily habits: tick each one off once a day, and keep a streak going.")
    language(2)
    examplesStartAt("2026-09-24 08:00")

    record("Habit") {
        has("id", Int)
        has("name", Text)
    }

    record("Done") {
        has("habit", Int)  // the id of the habit
        has("day", Date)
    }

    state {
        stored("habits", List(Habit)) {
            columns(id, name)
            row(1, "Walk")
            row(2, "Read")
        }
        stored("dones", List(Done)) {
            columns(habit, day)
            row(1, date("2026-09-22"))
            row(1, date("2026-09-23"))
            row(2, date("2026-09-20"))
        }
        has("draft", Text, "")
    }

    screen {
        text("date", "{the weekday of @today} {@today as a date}")
        field("draft", "New habit")
        button("add", "Add") {
            enabledWhen("@draft is not blank")
        }
        list("habits", of = Habit) {
            text("name")
            text("streak", "{the number of days in a row that have a @Done of this habit, counting back from @today, or from the day before @today when this habit has no @Done on @today} days")
            button("done", "Done today") {
                enabledWhen("this habit has no @Done on @today")
            }
        }
    }

    on(click, add) {
        step("add a @Habit to the end of @habits with @id = the highest @id in @habits + 1, or 1 when there is none and @name = @draft trimmed")
        step("clear @draft")
    }

    on(click, done) {
        step("add a @Done to the end of @dones with @habit = the @id of that habit and @day = @today")
    }

    always {
        see(streak, atLeast(0), every = habits)
        rule("no two @dones have the same @habit and the same @day")
        rule("no @Done has a @day after @today")
    }

    example("today") {
        see(date, "Thursday 24 Sep 2026")
        see(streak, "2 days", row = 1)
        see(streak, "0 days", row = 2)
        see(done, enabled, row = 1)
    }

    example("ticking a habit off") {
        click(done, row = 1)
        see(streak, "3 days", row = 1)
        see(done, disabled, row = 1)
    }

    example("the next day") {
        click(done, row = 1)
        wait(1d)
        see(date, "Friday 25 Sep 2026")
        see(done, enabled, row = 1)
        see(streak, "3 days", row = 1)
        click(done, row = 1)
        see(streak, "4 days", row = 1)
    }

    example("a missed day ends the streak") {
        wait(2d)
        see(date, "Saturday 26 Sep 2026")
        see(streak, "0 days", row = 1)
    }

    example("a new habit") {
        see(add, disabled)
        type(" Stretch ", into = draft)
        click(add)
        see(habits, rows = 3)
        see(name, "Stretch", row = 3)
        see(streak, "0 days", row = 3)
        see(draft, "")
    }

    example("kept after a restart") {
        type("Stretch", into = draft)
        click(add)
        click(done, row = 1)
        type("half a", into = draft)
        restart
        see(habits, rows = 3)
        see(name, "Stretch", row = 3)
        see(done, disabled, row = 1)
        see(draft, "")
    }
}
