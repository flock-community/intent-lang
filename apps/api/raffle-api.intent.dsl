app("RaffleApi") {
    purpose("The prize draw's entries over HTTP: anyone enters by name and gets a ticket code no other entry holds. An entry can be withdrawn, and an id is never handed out twice.")
    language(2)

    implements(raffle.raffleApi)

    examplesStartAt("2026-10-01 09:00")

    state {
        stored("entries", List(Entry)) {
            columns(id, name, code, enteredOn)
            row(1, "Ann", "K7MQ2R", date("2026-09-30"))
        }
        stored("nextId", Int, 2)  // the id the next entry gets; never goes down, so a withdrawn entry's id is not reused
    }

    derive {
        let("freeCode", "a random @TicketCode not among the @code of @entries")
    }

    endpoint("listEntries") {
        answer("200 with @entries")
    }

    endpoint("enter") {
        if("@name, trimmed, is blank") {
            answer("400 'A name is required'")
        }
        if("there is no @freeCode") {
            answer("409 'No ticket code is free'")
        }
        step("add an @Entry to the end of @entries with @id = @nextId, @name = @name trimmed, @code = @freeCode, @enteredOn = @today")
        step("increase @nextId by 1")
        answer("201 with the new entry")
    }

    endpoint("withdraw") {
        if("that entry does not exist") {
            answer("404 'No such entry'")
        }
        step("remove that entry from @entries")
        answer("204")
    }

    always {
        rule("no two @entries have the same @code")
        rule("@nextId never goes down")
    }

    example("entering gives a code") {
        steerRandom(TicketCode, "M8TX3Q")
        call(enter, name = " Bob ")
        see(enter.status, 201)
        see(enter.body.id, 2)
        see(enter.body.name, "Bob")
        see(enter.body.code, "M8TX3Q")
        see(enter.body.enteredOn, date("2026-10-01"))
    }

    example("a taken code is skipped") {
        steerRandom(TicketCode, "K7MQ2R", "Z2Y6FA")
        call(enter, name = "Cas")
        see(enter.body.code, "Z2Y6FA")
    }

    example("a blank name") {
        call(enter, name = "  ")
        see(enter.status, 400)
        see(enter.body.error, "A name is required")
    }

    example("a withdrawn entry's id is not handed out again") {
        call(withdraw, id = 1)
        see(withdraw.status, 204)
        steerRandom(TicketCode, "M8TX3Q")
        call(enter, name = "Dee")
        see(enter.body.id, 2)
        call(listEntries)
        see(listEntries.body, rows = 1)
        see(listEntries.body[1].name, "Dee")
    }

    example("withdrawing an entry that is not there") {
        call(withdraw, id = 7)
        see(withdraw.status, 404)
        see(withdraw.body.error, "No such entry")
    }

    example("an entry made the next day") {
        wait(1d)
        steerRandom(TicketCode, "W5RD9E")
        call(enter, name = "Eve")
        see(enter.body.enteredOn, date("2026-10-02"))
    }
}
