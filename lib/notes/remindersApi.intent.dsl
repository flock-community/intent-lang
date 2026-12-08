contract(notes.remindersApi) {
    purpose("Reminders at moments on the world's clock: a client in any time zone sends when, and every client lists the same moments, earliest first.")
    language(2)

    record(Reminder) {
        has(id, Int)
        has(text, Text)
        has(at, Instant)
    }

    endpoint(remind, POST, "/reminders", "sets a reminder for a moment") {
        body(text, Text)
        body(at, Instant)
        answers(201, Reminder)
        answers(400, Problem)
    }

    endpoint(due, GET, "/reminders", "the reminders, earliest first") {
        query(until, Maybe(Instant))  // only the reminders before this moment; all when absent
        answers(200, List(Reminder))
    }

    example("one moment, written in two zones") {
        call(remind, text = "Call Ann", at = "2026-09-24T09:00:00+02:00")
        see(remind.status, 201)
        see(remind.body.at, date("2026-09-24T07:00:00Z"))
        call(remind, text = "Standup", at = "2026-09-24T06:30:00Z")
        call(due)
        see(due.body, rows = 2)
        see(due.`body[1]`.text, "Standup")
        see(due.`body[2]`.text, "Call Ann")
        call(due, until = date("2026-09-24T07:00:00Z"))
        see(due.body, rows = 1)
        see(due.`body[1]`.text, "Standup")
    }
}
