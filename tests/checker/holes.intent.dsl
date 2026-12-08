app(Holes) {
    purpose("Every template hole is typed and nothing-safe: an answer's message too.")
    language(2)

    profile(api)

    contract {
        endpoint(solve, POST, "/tickets/{id}/solve", "solve") {
            path(id, ref(Ticket))
            answers(200, Ticket)
            answers(404, Problem)
            answers(409, Problem)
        }

        endpoint(greet, POST, "/greet", "greet") {
            body(who, Maybe(Text))
            body(name, Text)
            answers(200, Problem)
            answers(400, Problem)
        }
    }

    choice(Status, Open, Solved)

    record(Ticket) {
        has(id, Int)
        has(subject, Text)
        has(assignee, Maybe(Text), nothing)
        has(status, Status, Open)
    }

    state {
        has(tickets, List(Ticket)) {
            columns(id, subject)
            row(1, "Printer")
        }
        has(note, Maybe(Text), nothing)
        has(last, Text, "")
    }

    endpoint(solve) {
        if("that ticket does not exist") {
            answer("404 'No such ticket'")
        }
        if("that ticket's @status is @Solved") {
            answer("409 \"Already solved by {that ticket's @assignee}\"")  // expect: NOTHING
        }
        if("that ticket's @subject is ''") {
            answer("409 \"Nobody: {that ticket's @assignee, or \"no one\" when there is none}\"")  // expect-not: NOTHING
        }
        if("there is a @note") {
            answer("409 'Noted: {@note}'")  // expect-not: NOTHING
        }
        if("that ticket's @subject is 'x'") {
            answer("409 \"{that ticket's @subject, or \"?\" when there is none} by {that ticket's @assignee}\"")  // expect: NOTHING
        }
        step("set @last to \"solved for {that ticket's @assignee}\"")  // expect: NOTHING
        answer("200 with that ticket")
    }

    endpoint(greet) {
        if("@name is ''") {
            answer("400 'hello {@who}'")  // expect: NOTHING
        }
        answer("200 'hello {@name}'")  // expect-not: NOTHING
    }

    example("solving") {
        call(solve, id = 1)
        see(solve.status, 200)
    }
}
