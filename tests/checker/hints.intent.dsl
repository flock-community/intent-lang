app("Hints") {
    purpose("std.quality's hints on a small app: each on the line it is about, with a near miss next to it.")
    language(2)

    record("Item") {
        has("name", Text)
        has("price", Decimal)
    }

    state {
        has("items", List(Item), listOf())
        has("name", Text, "")
        has("count", Int, 0)
        has("last", Decimal, 0)
    }

    derive {
        let("total", "the sum of the @price of every item in @items")  // expect: UNTYPED
        let("shown", Decimal, "the sum of the @price of every item in @items")  // expect-not: UNTYPED
        let("blurb", "a very long description of the @items that goes on and on with many words that nobody reads at all because the sentence keeps going far past the point where a reader would stop and ask for the parts to be named")  // expect: LONG_SENTENCE
        let("short", "the number of @items")  // expect-not: LONG_SENTENCE
    }

    rules {
        rule("be friendly")  // expect: UNANCHORED
        rule("be friendly about @items")  // expect-not: UNANCHORED
        rule("the @count is never below zero")  // expect: UNCHECKED
        rule("an @Item counts as cheap when it is at most 5")  // expect-not: UNCHECKED
    }

    screen {
        text("count")  // expect: UNPROVEN
        text("heading", "Shop")  // expect-not: UNPROVEN
        text("sum", "{@shown}")  // expect-not: UNPROVEN
        button("add", "Add")  // expect-not: NO_HANDLER
        button("clear", "Clear")  // expect: NO_HANDLER
        list("items", of = Item) {
            text("name")  // expect: SHADOWED
            text("price")  // expect-not: SHADOWED
        }
    }

    on(click, add) {
        step("make it nice")  // expect: UNANCHORED
        step("increase @count by 1")  // expect-not: UNANCHORED
        step("if @total is above 100 then set @count to 0")  // expect: UNSTRUCTURED
        step("set @count to @total")
        step("set @last to @shown")
    }

    example("sum") {
        see(sum, "0.00")
        see(items, rows = 0)
    }
}
