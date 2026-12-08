app(NothingOnTheWire) {
    purpose("Nothing on the wire is null: a declared `T or nothing` is in every answer, so an example asks `= nothing`.")
    language(3)

    profile(api)

    contract {
        event(noteMade, Note, "note made")

        endpoint(note, GET, "/notes/{id}", "note") {
            path(id, Int)
            answers(200, Note)
            answers(404, Refusal)
        }
    }

    record(Note) {
        has(id, Int)
        has(text, Text)
        has(due, Maybe(Date))
    }

    record(Refusal) {
        has(error, Text)
    }

    state {
        has(notes, List(Note)) {
            columns(id, text)
            row(1, "Milk")
        }
    }

    endpoint(note) {
        if("there is no note in @notes whose @id is @id") {
            answer("404 'No such note'")
        }
        step("publish @noteMade with the note in @notes whose @id is @id")
        answer("200 with the note in @notes whose @id is @id")
    }

    example("a note without a due date") {
        call(note, id = 1)
        see(note.status, 200)
        see(note.body.due, nothing)
        see(note.body.due, absent)  // expect: STEP
        see(note.body.text, nothing)  // expect: STEP
        see(note.body.error, absent)  // expect-not: STEP
        see(noteMade.body.due, nothing)
        see(noteMade.body.due, absent)  // expect: STEP
    }

    example("an unknown note") {
        call(note, id = 9)
        see(note.status, 404)
        see(noteMade, absent)
    }
}
