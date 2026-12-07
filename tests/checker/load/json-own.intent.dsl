app("JsonOwn") {
    purpose("A spec of language 1 whose own record is called Json keeps it: the 1.1 type is a word read in its place.")
    language(2)

    record("Json") {
        has("x", Int)
    }

    state {
        has("j", Maybe(Json), nothing)  // expect-not: NEEDS_LANGUAGE
        has("js", List(Json), listOf())  // expect-not: NEEDS_LANGUAGE
        has("count", Int, 0)
    }

    screen {
        text("shown", "{@count}")
    }

    example("nothing yet") {
        see(shown, "0")
    }
}
