app("EffectChecks") {
    purpose("Effects: what reaches outside, and what takes it back.")
    language(2)

    profile(api)

    record("Booking") {
        has("id", Int)
        has("day", Text)
    }

    state {
        has("bookings", List(Booking), listOf())
    }

    endpoint("reserve", POST, "/bookings") {
        body("day", Text)
        answers(201, Booking)
        effect(external)
        undoneBy(cancel, id = "@reserve.body.id")
        step("add a @Booking to the end of @bookings with @id = the number of @bookings + 1 and the given @day")
        answer("201 with the new booking")
    }

    endpoint("cancel", POST, "/bookings/{id}/cancel") {
        path("id", Int)
        answers(200, Booking)
        step("remove the booking whose @id is @id from @bookings")
        answer("200 with that booking")
    }

    endpoint("charge", POST, "/charges") {
        body("day", Text)
        answers(201, Booking)
        effect(external)
        undoneBy(refund, id = "@charge.body.code")  // expect: UNKNOWN_NAME
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint("refund", POST, "/refunds") {
        body("id", Int)
        answers(200, Booking)
        effect(sometimes)  // expect: SYNTAX
        answer("200 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint("look", GET, "/bookings") {
        answers(200, List(Booking))
        effect(external)  // expect: EFFECT
        answer("200 with @bookings")
    }

    endpoint("pay", POST, "/pay") {
        body("amount", Int)
        body("note", Text)
        answers(201, Booking)
        effect(external, of = amount)
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint("payNote", POST, "/pay-note") {
        body("note", Text)
        answers(201, Booking)
        effect(external, of = note)  // expect: TYPE
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint("payNone", POST, "/pay-none") {
        body("note", Text)
        answers(201, Booking)
        effect(external, of = total)  // expect: UNKNOWN_NAME
        answer("201 with a @Booking with @id = 1 and @day = 'x'")
    }

    endpoint("again", POST, "/again") {
        body("day", Text)
        answers(201, Booking)
        undoneBy(again, day = "@day")  // expect: EFFECT
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint("gone", POST, "/gone") {
        body("day", Text)
        answers(201, Booking)
        undoneBy(nothing)  // expect: UNKNOWN_NAME
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint("peek", GET, "/bookings/peek") {
        answers(200, List(Booking))
        undoneBy(cancel, id = "@peek.body.id")  // expect: EFFECT
        answer("200 with @bookings")
    }

    endpoint("hold", POST, "/holds") {
        body("day", Text)
        answers(201, Booking)
        effect(external)
        undoneBy(reserve, day = "@day")  // expect: EFFECT
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint("book", POST, "/book") {
        body("day", Text)
        answers(201, Booking)
        effect(external)
        undoneBy(cancel)  // expect: EFFECT
        answer("201 with a @Booking with @id = 1 and the given @day")
    }

    endpoint("ping", POST, "/ping") {
        body("day", Text)
        effect(external)
        undoneBy(cancel, id = "@ping.body.id")  // expect: EFFECT
        answer("204")
    }

    example("reserve and cancel") {
        call(reserve, day = "Mon")
        see(reserve.status, 201)
        call(cancel, id = 1)
        see(cancel.status, 200)
    }
}
