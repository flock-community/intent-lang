app(ArgChecks) {
    purpose("Lists and records as call arguments; new lines in strings.")
    language(3)

    profile(api)

    contract {
        endpoint(want, POST, "/needs", "want") {
            body(needs, List(Need))
            answers(200, List(Need))
        }

        endpoint(note, POST, "/notes", "note") {
            body(text, Text)
            answers(200, Text)
        }

        endpoint(day, GET, "/day", "day") {
            query(at, Date)
            answers(200, Date)
        }

        endpoint(ping, GET, "/ping", "ping") {
            answers(200, Text)
        }
    }

    record(Need) {
        has(bundle, Text)
        has(minimum, Text)
    }

    state {
        has(needs, List(Need), listOf())
        has(notes, Text, "")
    }

    endpoint(want) {
        step("add every one of the given @needs to the end of @needs")
        answer("200 with @needs")
    }

    endpoint(note) {
        step("set @notes to the given @text")
        answer("200 with @notes")
    }

    endpoint(day) {
        answer("200 with @at")
    }

    endpoint(ping) {
        answer("200 with 'pong'")
    }

    example("lists and records") {
        call(want, needs = listOf(recordOf(bundle = "std.list", minimum = "1.0"), recordOf(bundle = "support.tickets", minimum = "2.1")))
        see(want.status, 200)
        see(want.body, rows = 2)
        see(want.`body[2]`.bundle, "support.tickets")
        call(want, needs = listOf(recordOf(bundle = "std.list")))  // expect: STEP
        call(want, needs = listOf(recordOf(bundel = "std.list", minimum = "1")))  // expect: STEP
        call(want, needs = recordOf(bundle = "std.list", minimum = "1"))  // expect: STEP
        call(note, text = "one\ntwo")
        see(note.body, "one\ntwo")
        call(day, at = date("2026-02-28"))
        call(day, at = date("2026-02-30"))  // expect: STEP
        call(ping)
        see(ping.body, "pong")
    }
}
