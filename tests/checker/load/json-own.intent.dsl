app(JsonOwn) {
    purpose("A spec whose own record is called Json keeps it: the type of that name is a word read in its place.")
    language(3)

    record(Json) {
        has(x, Int)
    }

    state {
        has(j, Maybe(Json), nothing)  // expect-not: NEEDS_LANGUAGE
        has(js, List(Json), listOf())  // expect-not: NEEDS_LANGUAGE
        has(count, Int, 0)
    }

    screen {
        text(shown, "{@count}")
    }

    example("nothing yet") {
        see(shown, "0")
    }
}
