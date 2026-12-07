app("PlainList") {
    purpose("A list of plain values shows each value as a row; it has no row elements.")
    language(2)

    state {
        has("tags", List(Text), listOf())
        has("nums", List(Int), listOf())
        has("more", List(Text), listOf())
    }

    screen {
        list("tags", of = Text)
        list("nums", of = Text)  // expect: BAD_BINDING
        list("things", of = Bogus)  // expect: UNKNOWN_NAME # expect: SYNTAX
        list("more", of = Text) {  // expect: SYNTAX
            text("value")
        }
    }
}
