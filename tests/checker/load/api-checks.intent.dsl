app(ApiChecks) {
    purpose("An api's own checks and hints: undeclared statuses, answers on every path, unproven endpoints and statuses.")
    language(3)

    profile(api)

    contract {
        endpoint(addNote, POST, "/notes", "add note") {
            body(text, Text)
            answers(201, Note)
            answers(400, Problem)
        }

        endpoint(getNote, GET, "/notes/{id}", "get note") {
            path(id, Int)
            answers(200, Note)
            answers(404, Problem)
        }

        endpoint(count, GET, "/count", "count") {
            answers(200, Int)
        }

        endpoint(clear, POST, "/clear", "clear") {
            answers(200, Int)
        }
    }

    record(Note) {
        has(id, Int)
        has(text, Text)
    }

    state {
        has(notes, List(Note), listOf())
    }

    endpoint(addNote) {  // expect-not: STATUS_UNPROVEN  # expect-not: UNPROVEN
        if("@text is blank") {
            answer("400 'Text is required'")
        }
        step("add a @Note to the end of @notes with @id = the number of @notes + 1 and the given @text")
        answer("201 with the new note")
    }

    endpoint(getNote) {  // expect: STATUS_UNPROVEN
        if("no note has that @id") {
            answer("410 'Gone'")  // expect: CONTRACT
        }
        answer("200 with that note")
    }

    endpoint(count) {  // expect: UNPROVEN  # expect: NO_ANSWER
        if("@notes is empty") {
            answer("200 with 0")
        }
        elseIf("the number of @notes is above 10") {
            answer("200 with 10")
        }
    }

    endpoint(clear) {  // expect: UNPROVEN
        if("@notes is empty") {
            answer("200 with 0")
            step("remove every note from @notes")  // expect: UNREACHABLE
        }
        else {
            step("remove every note from @notes")
            answer("200 with 0")
        }
    }

    example("a note") {
        call(addNote, text = "Buy milk")
        see(addNote.status, 201)
        call(addNote, text = "")
        see(addNote.status, 400)
        call(getNote, id = 1)
        see(getNote.status, 200)
    }
}
