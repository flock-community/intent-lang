app("SmallTypes") {
    purpose("1.1: a record without fields (in both spellings) and a choice with one value; a choice still needs a value.")
    language(2)

    record("Ping")  // expect-not: SYNTAX
    record("Pong")  // expect-not: SYNTAX
    choice("Kind", Ask)  // expect-not: SYNTAX
    choice("Empty")  // expect: SYNTAX

    state {
        has("pings", List(Ping), listOf())
        has("kind", Kind, Ask)
    }

    screen {
        text("shown", "{@kind}")
    }

    example("one value") {
        see(shown, "Ask")
    }
}
