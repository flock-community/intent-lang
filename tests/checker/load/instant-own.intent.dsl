app("InstantOwn") {
    purpose("A spec of language 1 whose own record is called Instant keeps it: the 1.1 type is a word read in its place.")
    language(2)

    record("Instant") {
        has("label", Text)
    }

    state {
        has("moments", List(Instant), listOf())  // expect-not: NEEDS_LANGUAGE
        has("count", Int, 0)
    }

    screen {
        text("shown", "{@count}")
    }

    example("nothing yet") {
        see(shown, "0")
    }
}
