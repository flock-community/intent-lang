// Every endpoint and every event of a contract has its sentence: the contract is all its user gets to read
// (tests/dsl.test.ts).
contract(my.notesApi) {
    purpose("The sentences of a contract's ports, each mistake on its line.")
    language(3)

    record(Note) {
        has(id, Int)
        has(text, Text)
    }

    event(noteAdded, Note, "a note was added, by anyone")
    event(noteRemoved, Note)  // expect: SYNTAX
    event(noteChanged, Note)  // a comment is not the sentence  // expect: SYNTAX

    endpoint(listNotes, GET, "/notes", "the notes, oldest first") {
        answers(200, List(Note))
    }

    endpoint(addNote, POST, "/notes") {  // expect: SYNTAX
        body(text, Text)  // what the note says
        answers(201, Note)
    }

    endpoint(removeNote, DELETE, "/notes/{id}", "takes a note away") {
        path(id, Int)
        answers(204)
    }
}
