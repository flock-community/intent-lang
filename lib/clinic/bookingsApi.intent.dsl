contract(clinic.bookingsApi) {
    language(3)

    choice(Role, Patient, Receptionist)

    choice(BookingStatus, Booked, Cancelled)

    refined(BookingCode, Text, count = 6, alphabet = "unambiguous letters and digits")

    record(Slot) {
        has(id, Int)
        has(start, DateTime)  // when the appointment begins, in the clinic's local time
        has(doctor, Text)
    }

    record(Booking) {
        has(id, Int)
        has(code, BookingCode)  // what the patient reads out at the desk or on the phone
        has(slot, ref(Slot))
        has(start, DateTime)  // the slot's start, copied when booked (a slot's start never changes)
        has(doctor, Text)  // the slot's doctor, copied when booked
        has(patient, Text)  // the patient the booking is for, as the key layer names them
        has(status, BookingStatus, Booked)
    }

    everyEndpoint { answers(401, Problem) }
    everyEndpoint { answers(403, Problem) }

    endpoint(openSlots, GET, "/slots/open", "the slots that can still be booked, earliest first") {
        answers(200, List(Slot))
    }

    endpoint(allSlots, GET, "/slots", "every slot, booked or not, earliest first") {
        answers(200, List(Slot))
    }

    endpoint(addSlot, POST, "/slots", "opens a slot with a doctor at a time") {
        body(start, DateTime)
        body(doctor, Text)
        answers(201, Slot)
        answers(400, Problem)
    }

    endpoint(removeSlot, DELETE, "/slots/{id}", "removes a slot, unless it is booked") {
        path(id, ref(Slot))
        answers(204)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint(book, POST, "/bookings", "books an open slot for the caller, and gives the booking its code") {
        body(slotId, ref(Slot))
        answers(201, Booking)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint(bookFor, POST, "/desk/bookings", "books an open slot for a patient, at the desk") {
        body(slotId, ref(Slot))
        body(patient, Text)
        answers(201, Booking)
        answers(400, Problem)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint(myBookings, GET, "/bookings/mine", "the caller's own bookings, earliest first") {
        answers(200, List(Booking))
    }

    endpoint(allBookings, GET, "/bookings", "every booking, earliest first") {
        answers(200, List(Booking))
    }

    endpoint(findBooking, GET, "/bookings/by-code/{code}", "the booking with that code") {
        path(code, BookingCode)
        answers(200, Booking)
        answers(404, Problem)
    }

    endpoint(cancelBooking, POST, "/bookings/{id}/cancel", "cancels a booking, up to 24 hours before it starts") {
        path(id, ref(Booking))
        answers(200, Booking)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint(deskCancel, POST, "/desk/bookings/{id}/cancel", "cancels a booking at the desk, however late") {
        path(id, ref(Booking))
        answers(200, Booking)
        answers(404, Problem)
        answers(409, Problem)
    }

    example("nothing is shown without a key") {
        call(openSlots)
        see(openSlots.status, 401)
        call(myBookings)
        see(myBookings.status, 401)
    }
}
