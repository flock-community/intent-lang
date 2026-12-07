app("TimeChecks") {
    purpose("Dates and the clock: wrong literals, and waits without a clock, are errors.")
    language(2)

    state {
        has("due", Date, date("2026-09-24"))
        has("at", DateTime, date("2026-09-24 09:00"))
        has("never", Date, date("2026-02-30"))  // expect: BAD_BINDING
        has("wrong", Date, "tomorrow")  // expect: BAD_BINDING
        has("count", Int, 0)
    }

    screen {
        text("due")
        button("up", "+")
    }

    on(click, up) {
        step("increase @count by 1")
    }

    example("no clock") {
        wait(1d)  // expect: STEP
        see(due, date("2026-09-24"))
    }

    example("units") {
        see(due, date("2026-09-24"))
    }
}
