app("ArgChecks") {
    purpose("Lists and records as call arguments; new lines in strings.")
    language(2)

    profile(api)

    record("Need") {
        has("bundle", Text)
        has("minimum", Text)
    }

    state {
        has("needs", List(Need), listOf())
        has("notes", Text, "")
    }

    endpoint("want", POST, "/needs") {
        body("needs", List(Need))
        answers(200, List(Need))
        step("add every one of the given @needs to the end of @needs")
        answer("200 with @needs")
    }

    endpoint("note", POST, "/notes") {
        body("text", Text)
        answers(200, Text)
        step("set @notes to the given @text")
        answer("200 with @notes")
    }

    endpoint("day", GET, "/day") {
        query("at", Date)
        answers(200, Date)
        answer("200 with @at")
    }

    endpoint("ping", GET, "/ping") {
        answers(200, Text)
        answer("200 with 'pong'")
    }

    example("lists and records") {
        call(want, needs = listOf(recordOf(bundle = "std.list", minimum = "1.0"), recordOf(bundle = "support.tickets", minimum = "2.1")))
        see(want.status, 200)
        see(want.body, rows = 2)
        see(want.body[2].bundle, "support.tickets")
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
