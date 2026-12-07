app("ClinicBooking") {
    purpose("The clinic's booking page for patients: sign in with your key, book an open slot, see your own bookings with their codes, and cancel one up to 24 hours before the appointment.")
    language(2)

    uses(clinic.bookingsApi, as = clinic, only = listOf(openSlots, book, myBookings, cancelBooking)) {
        testedWith("apps/held-out-4/clinic-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, apiKey)
        }
    }

    examplesStartAt("2026-09-28 09:00")

    design {
        look("A calm, friendly clinic page: white surfaces on a light neutral page, one centered column.")
        color(brand, teal)
        color(neutral, slate)
        color(danger, rose)
        font(sans)
        radius(large)
        density(comfortable)
    }

    state {
        has("keyDraft", Text, "")
        has("apiKey", Text, "")
        has("open", List(Slot), listOf())
        has("mine", List(Booking), listOf())
        has("message", Text, "")
        has("problem", Text, "")
    }

    screen {
        heading("Book an appointment", as = title)
        section("signIn", "Sign in", as = card) {
            visibleWhen("@apiKey is blank")
            field("keyDraft", "Your key", as = password)
            button("signInButton", "Sign in", as = primary) {
                enabledWhen("@keyDraft is not blank")
            }
        }
        text("message", as = toast) {
            visibleWhen("@message is not blank")
        }
        text("problem", as = alert) {
            visibleWhen("@problem is not blank")
        }
        section("booking", "Open appointments", as = card) {
            visibleWhen("@apiKey is not blank")
            list("open", of = Slot, as = table) {
                text("when", "{start as a moment}")
                text("doctor")
                button("bookSlot", "Book", as = primary)
            }
            text("noOpen", "No open appointments right now.", as = caption) {
                visibleWhen("@open is empty")
            }
        }
        section("bookingsCard", "My appointments", as = card) {
            visibleWhen("@apiKey is not blank")
            list("mine", of = Booking, as = table) {
                text("myWhen", "{start as a moment}")
                text("myDoctor", "{doctor}")
                text("code", as = code)
                text("state", is = "'Cancelled' when its @status is @Cancelled, otherwise 'Booked'", as = badge)
                button("cancel", "Cancel", as = secondary) {
                    visibleWhen("its @status is @Booked")
                }
            }
            text("noMine", "You have no appointments.", as = caption) {
                visibleWhen("@mine is empty")
            }
        }
    }

    on(click, signInButton) {
        step("set @apiKey to @keyDraft, trimmed")
        step("clear @keyDraft")
        step("clear @problem")
        step("call @clinic.openSlots")
        step("call @clinic.myBookings")
    }

    on(answer, of = clinic.openSlots) {
        if("its status is 200") {
            step("set @open to its body")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(answer, of = clinic.myBookings) {
        if("its status is 200") {
            step("set @mine to its body")
        }
        else {
            step("set @problem to the error")
        }
    }

    on(click, bookSlot) {
        step("clear @message")
        step("clear @problem")
        step("call @clinic.book with @slotId = that slot's @id")
    }

    on(answer, of = clinic.book) {
        if("its status is 201") {
            step("set @message to \"Booked. Your code is {its body's @code}\"")
            step("call @clinic.openSlots")
            step("call @clinic.myBookings")
        }
        else {
            step("set @problem to the error")
            step("call @clinic.openSlots")
        }
    }

    on(click, cancel) {
        step("clear @message")
        step("clear @problem")
        step("call @clinic.cancelBooking with @id = that booking's @id")
    }

    on(answer, of = clinic.cancelBooking) {
        if("its status is 200") {
            step("set @message to \"Cancelled the appointment with code {its body's @code}\"")
            step("call @clinic.openSlots")
            step("call @clinic.myBookings")
        }
        else {
            step("set @problem to the error")
        }
    }

    example("before signing in, nothing is shown") {
        see(signIn, shown)
        see(booking, hidden)
        see(bookingsCard, hidden)
        see(signInButton, disabled)
        snapshot("signed out")
    }

    example("a wrong key shows the refusal") {
        type("k-nobody", into = keyDraft)
        click(signInButton)
        see(problem, shown)
        see(booking, shown)
        see(open, rows = 0)
    }

    example("Ann signs in and sees open slots and her own appointments") {
        type("k-ann-4c1e", into = keyDraft)
        click(signInButton)
        see(signIn, hidden)
        see(open, rows = 3)
        see(when, "29 Sep 2026 09:00", row = 1, of = open)
        see(doctor, "Dr. Peters", row = 2, of = open)
        see(mine, rows = 2)
        see(code, "H3NB8D", row = 1, of = mine)
        see(code, "K7MQ2R", row = 2, of = mine)
        see(state, "Booked", every = mine)
        snapshot("signed in")
    }

    example("Bob books Tuesday 11:00 and sees his code") {
        type("k-bob-9d2a", into = keyDraft)
        click(signInButton)
        click(bookSlot, row = "Dr. Peters")
        see(message, shown)
        see(open, rows = 2)
        see(mine, rows = 3)
        see(state, "Cancelled", row = 1, of = mine)
        see(cancel, hidden, row = 1)
        see(state, "Booked", row = 2, of = mine)
        see(myWhen, "29 Sep 2026 11:00", row = 2, of = mine)
        see(myDoctor, "Dr. Peters", row = 2, of = mine)
        see(cancel, shown, row = 2)
    }

    example("a slot someone else just took shows why") {
        type("k-ann-4c1e", into = keyDraft)
        click(signInButton)
        call(clinic.book, as("Bob"), slotId = 2)
        click(bookSlot, row = 1)
        see(problem, "This slot is already booked")
        see(open, rows = 2)
    }

    example("Ann cancels in time and the slot opens again") {
        type("k-ann-4c1e", into = keyDraft)
        click(signInButton)
        click(cancel, row = "K7MQ2R")
        see(message, "Cancelled the appointment with code K7MQ2R")
        see(state, "Cancelled", row = 2, of = mine)
        see(open, rows = 4)
    }

    example("too late to cancel online") {
        type("k-ann-4c1e", into = keyDraft)
        click(signInButton)
        click(cancel, row = "H3NB8D")
        see(problem, "Too late to cancel online: call the clinic")
        see(state, "Booked", row = 1, of = mine)
    }

    example("a receptionist has no patient appointments") {
        type("k-rita-77b0", into = keyDraft)
        click(signInButton)
        see(open, rows = 3)
        see(problem, "Not allowed")
    }
}
