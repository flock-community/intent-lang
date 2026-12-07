app("Unions") {
    purpose("1.1: a union of records, told apart by a tag; its variants are records without a field named like the tag.")
    language(2)

    record("Daily") {
        has("at", Text)
    }

    record("Weekly") {
        has("day", Text)
        has("at", Text)
    }

    record("Tagged") {
        has("kind", Text)
    }

    union("Trigger", Daily(wire = "daily"), Weekly(wire = "weekly"))  // expect-not: SYNTAX
    union("Bad", Daily, Hourly)  // expect: UNKNOWN_NAME
    union("Clash", Daily, Tagged)  // expect: DUPLICATE
    union("Nested", Trigger, Daily)  // expect: NOT_YET
    union("Half", Daily(wire = "daily"), Weekly)  // expect: SYNTAX
    union("Twice", Daily, Daily)  // expect: DUPLICATE
    union("ByType", Daily, Tagged, by = type)  // expect-not: DUPLICATE

    state {
        has("next", Maybe(Trigger), nothing)
        has("count", Int, 0)
    }

    screen {
        text("shown", "{@count}")
    }

    example("nothing yet") {
        see(shown, "0")
    }
}
