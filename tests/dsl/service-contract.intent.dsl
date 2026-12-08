// A service's ports stand in its `contract` block, each with its sentence; its `endpoint(name)` blocks hold the
// steps. Each mistake on its line (tests/dsl.test.ts).
app(Notes) {
    purpose("The contract of a service, each mistake on its line.")
    language(2)
    profile(api)

    contract {
        event(noteAdded, Note, "a note was added, by anyone")
        event(noteRemoved, Note)  // expect: SYNTAX

        endpoint(listNotes, GET, "/notes", "the notes, oldest first") {
            answers(200, List(Note))
        }

        endpoint(addNote, POST, "/notes") {  // expect: SYNTAX
            body(text, Text)
            answers(201, Note)
        }

        endpoint(clearNotes, POST, "/notes/clear", "takes every note away") {
            answers(204)
            step("remove every note from @notes")  // expect: SYNTAX
        }

        endpoint(countNotes, GET, "/notes/count", "how many notes there are") {  // expect: CONTRACT
            answers(200, Int)
        }

        endpoint(firstNote) {  // expect: SYNTAX
            answers(200, Note)
        }

        everyEndpoint { answers(500, Problem) }  // expect: SYNTAX
    }

    record(Note) {
        has(id, Int)
        has(text, Text)
    }

    state {
        has(notes, List(Note), listOf())
    }

    event(noteChanged, Note, "a note was changed")  // expect: SYNTAX

    endpoint(listNotes) {
        answer("200 with @notes")
    }

    endpoint(addNote) {
        body(title, Text)  // expect: CONTRACT
        step("add a @Note to the end of @notes with @id = the number of @notes + 1 and the given @text")
        step("publish @noteAdded with the new note")
        answer("201 with the new note")
    }

    endpoint(clearNotes) {
        step("remove every note from @notes")
        answer("204")
    }

    endpoint(removeNote) {  // expect: CONTRACT
        answer("204")
    }

    endpoint(lastNote, GET, "/notes/last") {  // expect: SYNTAX
        answers(200, Note)
        answer("200 with the last of @notes")
    }
}
