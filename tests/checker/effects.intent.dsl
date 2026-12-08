app(EffectChecks) {
    purpose("Effects: what reaches outside, and what takes it back.")
    language(2)

    profile(api)

    contract {
        endpoint(reserve, POST, "/bookings", "reserve") {
            body(day, Text)
            answers(201, Booking)
            effect(external)
            undoneBy(cancel, id = "@reserve.body.id")
        }

        endpoint(cancel, POST, "/bookings/{id}/cancel", "cancel") {
            path(id, Int)
            answers(200, Booking)
        }

        endpoint(charge, POST, "/charges", "charge") {
            body(day, Text)
            answers(201, Booking)
            effect(external)
            undoneBy(refund, id = "@charge.body.code")  // expect: UNKNOWN_NAME
        }

        endpoint(refund, POST, "/refunds", "refund") {
            body(id, Int)
            answers(200, Booking)
            effect(sometimes)  // expect: SYNTAX
        }

        endpoint(look, GET, "/bookings", "look") {
            answers(200, List(Booking))
            effect(external)  // expect: EFFECT
        }

        endpoint(pay, POST, "/pay", "pay") {
            body(amount, Int)
            body(note, Text)
            answers(201, Booking)
            effect(external, of = amount)
        }

        endpoint(payNote, POST, "/pay-note", "pay note") {
            body(note, Text)
            answers(201, Booking)
            effect(external, of = note)  // expect: TYPE
        }

        endpoint(payNone, POST, "/pay-none", "pay none") {
            body(note, Text)
            answers(201, Booking)
            effect(external, of = total)  // expect: UNKNOWN_NAME
        }

        endpoint(again, POST, "/again", "again") {
            body(day, Text)
            answers(201, Booking)
            undoneBy(again, day = "@day")  // expect: EFFECT
        }

        endpoint(gone, POST, "/gone", "gone") {
            body(day, Text)
            answers(201, Booking)
            undoneBy(nothing)  // expect: UNKNOWN_NAME
        }

        endpoint(peek, GET, "/bookings/peek", "peek") {
            answers(200, List(Booking))
            undoneBy(cancel, id = "@peek.body.id")  // expect: EFFECT
        }

        endpoint(hold, POST, "/holds", "hold") {
            body(day, Text)
            answers(201, Booking)
            effect(external)
            undoneBy(reserve, day = "@day")  // expect: EFFECT
        }

        endpoint(book, POST, "/book", "book") {
            body(day, Text)
            answers(201, Booking)
            effect(external)
            undoneBy(cancel)  // expect: EFFECT
        }

        endpoint(ping, POST, "/ping", "ping") {
            body(day, Text)
            effect(external)
            undoneBy(cancel, id = "@ping.body.id")  // expect: EFFECT
        }
    }

    record(Booking) {
        has(id, Int)
        has(day, Text)
    }

    state {
        has(bookings, List(Booking), listOf())
    }

    endpoint(reserve) {
        step("add a @Booking to the end of @bookings with @id = the number of @bookings + 1 and the given @day")
        answer("201 with the new booking")
    }

    endpoint(cancel) {
        step("remove the booking whose @id is @id from @bookings")
        answer("200 with that booking")
    }

    endpoint(charge) {
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint(refund) {
        answer("200 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint(look) {
        answer("200 with @bookings")
    }

    endpoint(pay) {
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint(payNote) {
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint(payNone) {
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint(again) {
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint(gone) {
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint(peek) {
        answer("200 with @bookings")
    }

    endpoint(hold) {
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint(book) {
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint(ping) {
        answer("204")
    }

    example("reserve and cancel") {
        call(reserve, day = "Mon")
        see(reserve.status, 201)
        call(cancel, id = 1)
        see(cancel.status, 200)
    }
}
