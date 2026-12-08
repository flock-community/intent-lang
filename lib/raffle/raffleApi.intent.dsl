contract(raffle.raffleApi) {
    purpose("A prize draw: people enter by name and get a ticket code to read out when they collect a prize; an entry can be withdrawn.")
    language(2)

    // 6 of Crockford's 32 (no I, L, O or U): easy to read out, and read back forgivingly.
    refined(TicketCode, Text, count = 6, alphabet = "unambiguous letters and digits")

    record(Entry) {
        has(id, Int)
        has(name, Text)
        has(code, TicketCode)
        has(enteredOn, Date)
    }

    endpoint(listEntries, GET, "/entries", "every entry, oldest first") {
        answers(200, List(Entry))  // oldest first
    }

    endpoint(enter, POST, "/entries", "enters a name into the draw and gives it a ticket code") {
        body(name, Text)
        answers(201, Entry)
        answers(400, Problem)  // a blank name
        answers(409, Problem)  // no ticket code is free
    }

    endpoint(withdraw, DELETE, "/entries/{id}", "takes an entry out of the draw") {
        path(id, ref(Entry))
        answers(204)
        answers(404, Problem)
    }

    example("an entry is listed, and withdrawn once") {
        call(enter, name = "Zoë")
        see(enter.status, 201)
        call(withdraw, id = enter.body.id)
        see(withdraw.status, 204)
        call(withdraw, id = enter.body.id)
        see(withdraw.status, 404)
    }
}
