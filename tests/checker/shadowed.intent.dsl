app("Shadowed") {
    purpose("A row element whose name is both a field of the row and an app-level name.")
    language(2)

    record("Booking") {
        has("party", Int)
    }

    state {
        has("bookings", List(Booking), listOf())
        has("party", Text, "")
    }

    screen {
        field("party", "Party")
        list("bookings", of = Booking) {
            text("party")  // expect: SHADOWED
        }
    }

    example("nothing") {
        see(bookings, rows = 0)
    }
}
