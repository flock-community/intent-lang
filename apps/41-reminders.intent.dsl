app("Reminders") {
    purpose("Two quick reminders and the list of reminders, earliest first, each at its moment in UTC.")
    language(2)

    uses(notes.remindersApi, as = reminders, only = listOf(remind, due)) {
        testedWith("apps/api/reminders-api.intent.dsl")
    }

    state {
        has("rows", List(Reminder), listOf())
        has("problem", Text, "")
    }

    screen {
        button("standup", "Standup at 06:30 UTC")
        button("call", "Call Ann at 07:00 UTC")
        text("problem")
        list("rows", of = Reminder) {
            text("text")
            text("at")
        }
        text("earliest", is = "\"First: {the @at of the first of @rows, or \"nothing yet\"}\"")
    }

    on(start) {
        step("call @reminders.due")
    }

    on(click, standup) {
        step("call @reminders.remind with @text = 'Standup' and @at = 2026-09-24T06:30:00Z")
    }

    on(click, call) {
        step("call @reminders.remind with @text = 'Call Ann' and @at = 2026-09-24T07:00:00Z")
    }

    on(answer, of = reminders.remind) {
        if("its status is 201") {
            step("clear @problem")
            step("call @reminders.due")
        }
        else {
            step("set @problem to 'Not added'")
        }
    }

    on(answer, of = reminders.due) {
        if("its status is 200") {
            step("set @rows to its body")
        }
    }

    example("earliest first, whatever the order they were added in") {
        see(earliest, "First: nothing yet")
        click(call)
        click(standup)
        see(rows, rows = 2)
        see(text, "Standup", row = 1)
        see(at, "2026-09-24T06:30:00Z", row = 1)
        see(at, "2026-09-24T07:00:00Z", row = 2)
        see(earliest, "First: 2026-09-24T06:30:00Z")
        see(problem, "")
    }
}
