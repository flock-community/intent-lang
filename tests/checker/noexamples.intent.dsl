app("NoExamples") {  // expect: NO_EXAMPLES
    purpose("An app with a clock and no examples: nothing proves it, and nothing handles the tick.")
    language(2)

    record("Item") {
        has("name", Text)
        has("price", Decimal)
    }

    state {
        has("items", List(Item), listOf())
        has("seconds", Int, 0)
        has("picked", Maybe(Text), nothing)
    }

    clock(1s)  // expect: NO_HANDLER

    screen {
        text("seconds")
        button("pick", "Pick")
    }

    on(click, pick) {
        step("set @picked to the @name of the item where @price is above 3")  // expect: SPELLING  # expect-not: NOTHING  (a T or nothing fits @picked)
        step("set @picked to the @name of the item whose @price is above 3, or '' when there is none")  // expect-not: SPELLING  # expect-not: NOTHING
    }
}
