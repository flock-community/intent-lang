app(InstantOwn) {
    purpose("A spec whose own record is called Instant keeps it: the type of that name is a word read in its place.")
    language(3)

    record(Instant) {
        has(label, Text)
    }

    state {
        has(moments, List(Instant), listOf())  // expect-not: NEEDS_LANGUAGE
        has(count, Int, 0)
    }

    screen {
        text(shown, "{@count}")
    }

    example("nothing yet") {
        see(shown, "0")
    }
}
