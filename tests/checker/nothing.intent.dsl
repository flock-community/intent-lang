app("NothingChecks") {
    purpose("A value that may be absent is handled where it is used.")
    language(2)

    record("Book") {
        has("id", Int)
        has("rating", Maybe(Int))
    }

    state {
        has("picked", Maybe(Int), nothing)
        has("items", List(Int), listOf())
        has("total", Int, 0)
        has("books", List(Book), listOf())
    }

    derive {
        let("shown", "the item equal to @picked")  // expect: NOTHING
        let("safe", "the item equal to @picked, or 0 when there is none")
        let("rated", "the @rating of the book whose @id is 1")  // expect-not: NOTHING  (a derived value may be nothing: Int or nothing)
        let("ratedSafe", "the @rating of the book whose @id is 1, or 0 when there is none")
        let("lookedUp", Int, "the @rating of the book whose @id is 2")  // expect: NOTHING
        let("lookedUpSafe", "the @rating of the book whose @id is 2, or 0 when there is none")
        let("lookedUpWhere", "the @rating of the book where @id is 3")  // expect: SPELLING
        let("both", "@picked plus the @rating of the book whose @id is @total, or 0 when there is none")  // expect-not: NOTHING  (the elvis covers the whole value)
        let("bogus", "the @thing whose @id is 1")  // expect: UNKNOWN_NAME
    }

    screen {
        text("total")
        button("add", "Add")
        button("pick", "Pick")
    }

    on(click, pick) {
        step("set @picked to 2")
        step("set @total to the @rating of the @total whose @id is 1, or 0 when there is none")  // expect: UNKNOWN_NAME
    }

    on(click, add) {
        step("increase @total by @picked")  // expect: NOTHING
        if("there is a @picked") {
            step("increase @total by @picked")
        }
        if("there is no @picked") {
            stop
        }
        step("increase @total by @picked")
    }

    example("adds") {
        click(pick)
        click(add)
        see(total, "4")
    }
}
