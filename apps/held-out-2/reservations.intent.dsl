app("Reservations") {
    purpose("Tonight's reservations for a small restaurant with 8 tables of 2, 4 or 6 seats.")
    purpose("Staff book a party into a fixed time slot; the system gives the smallest free table that fits.")
    purpose("A reservation holds its table for its own slot and the next one. Staff can cancel and mark arrivals.")
    language(2)

    import(ui.admin)
    import(std.feedback)

    component("StatusPill", "Tinted per value: Booked in brand, Arrived in success.", as = badge)
    component("BoardCard", "The section title as a small semibold heading at the top, above its content.", as = card)

    choice("Status", Booked, Arrived)

    record("DiningTable") {
        has("number", Int)
        has("seats", Int)
    }

    record("Slot") {
        has("label", Text)  // the start time as shown, e.g. "19:00"
        has("position", Int)  // 1 for the first slot of the evening, 7 for the last
    }

    record("Reservation") {
        has("id", Int)
        has("guest", Text)
        has("phone", Text)
        has("party", Int)  // number of guests (covers)
        has("time", Text)  // the label of its slot
        has("tableNo", Int)  // the number of its table
        has("status", Status, Booked)
    }

    state {
        has("tables", List(DiningTable)) {
            columns(number, seats)
            row(1, 2)
            row(2, 2)
            row(3, 2)
            row(4, 4)
            row(5, 4)
            row(6, 4)
            row(7, 6)
            row(8, 6)
        }
        has("slots", List(Slot)) {
            columns(label, position)
            row("18:00", 1)
            row("18:30", 2)
            row("19:00", 3)
            row("19:30", 4)
            row("20:00", 5)
            row("20:30", 6)
            row("21:00", 7)
        }
        has("reservations", List(Reservation)) {
            columns(id, guest, phone, party, time, tableNo, status)
            row(1, "Mulder", "06 1234 5601", 5, "20:00", 7, Booked)
            row(2, "Jansen", "06 1234 5602", 2, "18:00", 1, Arrived)
            row(3, "Bakker", "06 1234 5603", 6, "19:00", 7, Booked)
            row(4, "De Vries", "06 1234 5604", 4, "18:30", 4, Booked)
            row(5, "Smit", "06 1234 5605", 2, "19:30", 1, Booked)
            row(6, "Visser", "06 1234 5606", 3, "19:00", 5, Booked)
            row(7, "Meijer", "06 1234 5607", 2, "20:30", 1, Booked)
        }
        has("nextId", Int, 8)  // the id the next reservation gets
        has("guestName", Text, "")
        has("phoneNumber", Text, "")
        has("partyText", Text, "")
        has("slotChoice", Maybe(Text), nothing)  // the label of the chosen slot; nothing until one is chosen
    }

    derive {
        let("partySize", "@partyText read as a whole number")
        let("cleanName", "@guestName trimmed")
        let("cleanPhone", "@phoneNumber trimmed")
        let("bestTable", "among the @tables with at least @partySize @seats that are free at the slot labelled @slotChoice and also free at the slot right after it (when there is one), the @number of the one with the fewest @seats, the lowest @number on ties; 0 when there is no such table")
        let("sorted", "the @reservations ordered by the @position of the slot labelled with their @time, earliest first, then by @tableNo, lowest first")
        let("covers", "the sum of the @party of all @reservations")
        let("reservationCount", "the number of @reservations")
        let("arrivedCovers", "the sum of the @party of the @reservations whose @status is @Arrived")
        let("conflicts", "the number of @reservations that hold their table at a slot where another reservation also holds it, plus the number of @reservations whose @party is more than the @seats of their table")
    }

    screen {
        section("page", as = main) {
            heading("Tonight's service")
            section("stats", as = grid) {
                section("coversStat", as = StatCard) {
                    text("coversLabel", "Covers booked")
                    text("covers")
                }
                section("countStat", as = StatCard) {
                    text("countLabel", "Reservations")
                    text("reservationCount")
                }
                section("arrivedStat", as = StatCard) {
                    text("arrivedLabel", "Guests arrived")
                    text("arrivedCovers")
                }
            }
            text("conflictAlert", "{conflicts} reservations overlap or do not fit their table", as = alert) {
                visibleWhen("@conflicts is above 0")
            }
            section("bookForm", "New reservation", as = BoardCard) {
                section("bookFields", as = row) {
                    field("guestName", "Guest name")
                    field("phoneNumber", "Phone")
                    field("partyText", "Party size")
                    select("slotChoice", "Time", from = slots.label)
                }
                button("book", "Book table", as = primary)
            }
            section("board", as = row) {
                look("The reservations card takes two thirds of the width, the free tables card one third; both start at the top.")
                section("overview", "Reservations", as = BoardCard) {
                    list("reservationsShown", of = Reservation, is = "@sorted", as = table) {
                        visibleWhen("@reservations is not empty")
                        text("time")
                        text("tableLabel", "Table {tableNo}")
                        text("guest")
                        text("phone", as = caption)
                        text("partyLabel", "{party} guests")
                        text("status", as = StatusPill)
                        button("arrive", "Mark arrived", as = secondary) {
                            enabledWhen("its @status is @Booked")
                        }
                        button("cancel", "Cancel", as = ghost)
                    }
                    section("noReservations", as = EmptyState) {
                        visibleWhen("@reservations is empty")
                        text("emptyTitle", "No reservations tonight")
                        text("emptyHint", "New bookings appear here, sorted by time.")
                    }
                }
                section("availability", "Free tables per slot", as = BoardCard) {
                    list("slotGrid", of = Slot, is = "@slots", as = table) {
                        text("label")
                        text("freeTables", is = "the @tables free at this slot as 'T' followed by the @number, lowest @number first, joined with ', '; 'None' when no table is free")
                        text("freeCount", is = "'N free', where N is the number of @tables free at this slot", as = badge)
                    }
                    text("availabilityHint", "A new booking also needs its table free for the next slot.", as = caption)
                }
            }
        }
        use("toast", Toast)
    }

    on(click, book) {
        if("@guestName is blank") {
            step("set @toast.message to \"Enter the guest's name\"")
            stop
        }
        if("@phoneNumber is blank or contains no digit") {
            step("set @toast.message to 'Enter a phone number'")
            stop
        }
        if("@partySize is not a whole number from 1 to 6") {
            step("set @toast.message to 'Party size must be a whole number from 1 to 6'")
            stop
        }
        if("there is no @slotChoice") {
            step("set @toast.message to 'Choose a time slot'")
            stop
        }
        if("@bestTable is 0") {
            step("set @toast.message to 'No free table for a party of {partySize} at {slotChoice}'")
            stop
        }
        step("set @toast.message to 'Booked table {bestTable} for {cleanName} at {slotChoice}'")
        step("add a @Reservation to the end of @reservations with @id @nextId, @guest @cleanName, @phone @cleanPhone, @party @partySize, @time @slotChoice, @tableNo @bestTable (as computed before adding) and @status @Booked")
        step("increase @nextId by 1")
        step("clear @guestName, @phoneNumber and @partyText; keep @slotChoice")
    }

    on(click, arrive) {
        step("set the @status of that reservation to @Arrived")
        step("set @toast.message to 'Marked {guest} as arrived', with the @guest of that reservation")
    }

    on(click, cancel) {
        step("set @toast.message to 'Cancelled {guest} at {time}', with the @guest and @time of that reservation")
        step("remove that reservation from @reservations")
    }

    rules {
        rule("A reservation holds its table at its own slot and at the next slot in @slots order: a 19:00 reservation holds 19:00 and 19:30; a 21:00 reservation holds only 21:00.")
        rule("A table is free at a slot when no reservation in @reservations holds it at that slot.")
        rule("Two @reservations never hold the same table at the same slot, and a @party is never seated at a table with fewer @seats than its @party.")
        rule("Cancel removes the reservation at once, also when its @status is @Arrived (a @party that left early frees its table); there is no undo.")
        rule("When nothing fits, nothing is booked and @guestName, @phoneNumber, @partyText and @slotChoice keep what was typed, so staff can try another @time.")
    }

    always {
        see(conflictAlert, hidden)
        see(slotGrid, rows = atLeast(7))
        see(slotGrid, rows = atMost(7))
        see(reservationsShown, rows = atMost(32))  // 8 tables, at most 4 two-slot bookings each
    }

    example("tonight's overview is sorted by time, then by table") {
        see(reservationsShown, rows = 7)
        see(guest, "Jansen", row = 1)
        see(guest, "De Vries", row = 2)
        see(guest, "Visser", row = 3)
        see(guest, "Bakker", row = 4)
        see(guest, "Smit", row = 5)
        see(guest, "Mulder", row = 6)
        see(guest, "Meijer", row = 7)
        see(time, "19:00", row = 3)
        see(tableLabel, "Table 5", row = 3)
        see(tableLabel, "Table 7", row = 4)
        see(phone, "06 1234 5602", row = 1)
        see(partyLabel, "6 guests", row = 4)
        see(status, Arrived, row = 1)
        see(status, Booked, row = 2)
        see(arrive, disabled, row = 1)
        see(arrive, enabled, row = 2)
        see(noReservations, hidden)
        see(toast.message, hidden)
        snapshot("tonight's overview")
    }

    example("the covers count") {
        see(covers, 24)
        see(reservationCount, 7)
        see(arrivedCovers, 2)
    }

    example("the free tables per slot") {
        see(slotGrid, rows = 7)
        see(label, "18:00", row = 1)
        see(freeTables, "T2, T3, T4, T5, T6, T7, T8", row = 1)
        see(freeCount, "7 free", row = 1)
        see(freeTables, "T2, T3, T5, T6, T7, T8", row = 2)
        see(freeTables, "T1, T2, T3, T6, T8", row = 3)
        see(freeCount, "5 free", row = 3)
        see(freeTables, "T2, T3, T4, T6, T8", row = 4)
        see(freeTables, "T2, T3, T4, T5, T6, T8", row = 5)
        see(freeTables, "T2, T3, T4, T5, T6, T8", row = 6)
        see(label, "21:00", row = 7)
        see(freeTables, "T2, T3, T4, T5, T6, T7, T8", row = 7)
    }

    example("the smallest free table that fits") {
        type("Peters", into = guestName)
        type("06 5550 0001", into = phoneNumber)
        type("3", into = partyText)
        choose("19:00", in = slotChoice)
        click(book)
        see(toast.message, "Booked table 6 for Peters at 19:00")
        see(reservationsShown, rows = 8)
        see(guest, "Peters", row = 4)
        see(tableLabel, "Table 6", row = 4)
        see(status, Booked, row = 4)
        see(covers, 27)
        see(reservationCount, 8)
        see(guestName, "")
        see(phoneNumber, "")
        see(partyText, "")
        see(slotChoice, "19:00")
        see(freeTables, "T1, T2, T3, T8", row = 3)
        see(freeTables, "T2, T3, T4, T8", row = 4)
        snapshot("booked")
        type("Kramer", into = guestName)
        type("06 5550 0002", into = phoneNumber)
        type("2", into = partyText)
        click(book)
        see(toast.message, "Booked table 2 for Kramer at 19:00")
        see(covers, 29)
    }

    example("a booking holds its table for two slots") {
        type("Kok", into = guestName)
        type("06 5550 0003", into = phoneNumber)
        type("6", into = partyText)
        choose("19:30", in = slotChoice)
        click(book)
        see(toast.message, "Booked table 8 for Kok at 19:30")
        see(freeTables, "T2, T3, T4, T6", row = 4)
        see(freeTables, "T2, T3, T4, T5, T6", row = 5)
        see(freeTables, "T2, T3, T4, T5, T6, T8", row = 6)
        type("Dekker", into = guestName)
        type("06 5550 0004", into = phoneNumber)
        type("6", into = partyText)
        choose("18:30", in = slotChoice)
        click(book)
        see(toast.message, "Booked table 8 for Dekker at 18:30")
        see(freeTables, "T2, T3, T5, T6, T7", row = 2)
        see(freeTables, "T1, T2, T3, T6", row = 3)
        type("Ek", into = guestName)
        type("06 5550 0009", into = phoneNumber)
        type("5", into = partyText)
        click(book)
        see(toast.message, "No free table for a party of 5 at 18:30")
    }

    example("nothing fits") {
        type("Kok", into = guestName)
        type("06 5550 0003", into = phoneNumber)
        type("6", into = partyText)
        choose("19:30", in = slotChoice)
        click(book)
        type("Dekker", into = guestName)
        type("06 5550 0004", into = phoneNumber)
        type("5", into = partyText)
        choose("20:00", in = slotChoice)
        click(book)
        see(toast.message, "No free table for a party of 5 at 20:00")
        see(reservationsShown, rows = 8)
        see(covers, 30)
        see(guestName, "Dekker")
        see(partyText, "5")
        see(slotChoice, "20:00")
        snapshot("nothing fits")
    }

    example("cancelling frees the table") {
        click(cancel, row = "Bakker")
        see(toast.message, "Cancelled Bakker at 19:00")
        see(reservationsShown, rows = 6)
        see(guest, "Smit", row = 4)
        see(covers, 18)
        see(reservationCount, 6)
        see(freeTables, "T1, T2, T3, T6, T7, T8", row = 3)
        see(freeTables, "T2, T3, T4, T6, T7, T8", row = 4)
        type("Bos", into = guestName)
        type("06 5550 0005", into = phoneNumber)
        type("6", into = partyText)
        choose("19:00", in = slotChoice)
        click(book)
        see(toast.message, "Booked table 7 for Bos at 19:00")
        see(tableLabel, "Table 7", row = 4)
    }

    example("marking a party as arrived") {
        see(arrive, enabled, row = 5)
        click(arrive, row = "Smit")
        see(toast.message, "Marked Smit as arrived")
        see(status, Arrived, row = 5)
        see(arrive, disabled, row = 5)
        see(arrivedCovers, 4)
        see(covers, 24)
        see(reservationsShown, rows = 7)
    }

    example("checks before booking") {
        click(book)
        see(toast.message, "Enter the guest's name")
        type("Peters", into = guestName)
        click(book)
        see(toast.message, "Enter a phone number")
        type("abc", into = phoneNumber)
        click(book)
        see(toast.message, "Enter a phone number")
        type("06 5550 0001", into = phoneNumber)
        type("7", into = partyText)
        click(book)
        see(toast.message, "Party size must be a whole number from 1 to 6")
        type("two", into = partyText)
        click(book)
        see(toast.message, "Party size must be a whole number from 1 to 6")
        type("2", into = partyText)
        click(book)
        see(toast.message, "Choose a time slot")
        see(reservationsShown, rows = 7)
        see(covers, 24)
        click(toast, part = "dismiss")
        see(toast.message, hidden)
    }

    example("an empty evening") {
        click(cancel, row = 1)
        click(cancel, row = 1)
        click(cancel, row = 1)
        click(cancel, row = 1)
        click(cancel, row = 1)
        click(cancel, row = 1)
        click(cancel, row = 1)
        see(toast.message, "Cancelled Meijer at 20:30")
        see(reservationsShown, hidden)
        see(noReservations, shown)
        see(emptyTitle, "No reservations tonight")
        see(covers, 0)
        see(reservationCount, 0)
        see(freeTables, "T1, T2, T3, T4, T5, T6, T7, T8", row = 3)
        see(freeCount, "8 free", row = 3)
        snapshot("no reservations")
    }

    example("names and phone numbers are stored trimmed") {
        type("  Peters ", into = guestName)
        type(" 06 5550 0001 ", into = phoneNumber)
        type("3", into = partyText)
        choose("19:00", in = slotChoice)
        click(book)
        see(toast.message, "Booked table 6 for Peters at 19:00")
        see(guest, "Peters", row = 4, of = reservationsShown)
        see(phone, "06 5550 0001", row = 4, of = reservationsShown)
    }
}
