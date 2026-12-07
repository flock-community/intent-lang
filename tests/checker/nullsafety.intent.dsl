app("NullSafety") {
    purpose("`T or nothing` works like Kotlin's `T?`: it is not a T, and a sentence handles nothing before it uses one.")
    language(2)

    record("Item") {
        has("id", Int)
        has("price", Int)
        has("note", Maybe(Text))
    }

    record("Ticket") {
        has("id", Int)
        has("title", Text)
        has("tags", List(Text))
    }

    state {
        has("items", List(Item), listOf())
        has("count", Int, 0)
        has("draft", Text, "")
        has("flag", Bool, false)
        has("maybeN", Maybe(Int), nothing)
        has("maybeText", Maybe(Text), nothing)
        has("maybeBool", Maybe(Bool), nothing)
        has("picked", Maybe(Ticket), nothing)
        has("kept", Maybe(Int), nothing)
    }

    derive {
        let("plain", Int, "@maybeN, or 0 when there is none")  // expect-not: NOTHING
        let("cast", Int, "@maybeN when there is a @maybeN, otherwise 0")  // expect-not: NOTHING
        let("castElse", Int, "0 when there is no @maybeN, otherwise @maybeN")  // expect-not: NOTHING
        let("bare", Int, "@maybeN")  // expect: NOTHING
        let("maybeTitle", "@picked's @title")  // expect-not: NOTHING
        let("titleOrNone", Text, "@picked's @title, or '' when there is none")  // expect-not: NOTHING
        let("shuffled", "the letters of @maybeText sorted the way a card player would")  // expect: NOTHING
        let("shuffledSafe", "the letters of @maybeText sorted the way a card player would, or none when there is none")  // expect-not: NOTHING
    }

    screen {
        text("count")
        text("shown", "n = {@maybeN}")  // expect: NOTHING
        text("shownSafe", "n = {@maybeN, or 0 when there is none}")  // expect-not: NOTHING
        section("some") {
            visibleWhen("there is a @maybeN")
            text("inside", "n = {@maybeN}")  // expect-not: NOTHING
        }
        list("items", of = Item) {
            text("note", is = "its @note")  // expect: NOTHING
            text("noteSafe", is = "its @note, or '' when there is none")  // expect-not: NOTHING
            text("noteShown", is = "its @note") {  // expect-not: NOTHING
                visibleWhen("there is a @note")
            }
        }
        button("uses", "Uses")
        button("casts", "Casts")
        button("ends", "Ends")
        button("elvis", "Elvis")
    }

    on(click, uses) {
        step("set @count to @count plus @maybeN")  // expect: NOTHING
        step("set @count to @maybeN")  // expect: NOTHING
        step("set @kept to @maybeN")  // expect-not: NOTHING
        step("set @kept to @count")  // expect-not: NOTHING
        step("set @draft to @picked's @title")  // expect: NOTHING
        step("set @draft to 'n = {@maybeN}'")  // expect: NOTHING
        step("set @draft to @maybeText trimmed")  // expect: NOTHING
        step("add an @Item to the end of @items with @id = 1, @price = @maybeN and @note = nothing")  // expect: NOTHING
        step("add an @Item to the end of @items with @id = 2, @price = 3 and @note = @maybeText")  // expect-not: NOTHING
        step("set @count to the @price of the item whose @id is 1")  // expect: NOTHING
        step("set @count to the highest @id in @items")  // expect: NOTHING
        step("set @count to the highest @id in @items + 1 (1 when there are none)")  // expect-not: NOTHING
        step("set @count to nothing")  // expect: NOTHING
        if("@maybeN is above 3") {  // expect: NOTHING
            stop
        }
        if("@maybeText contains 'a'") {  // expect: NOTHING
            stop
        }
        if("@maybeText is empty") {  // expect: NOTHING
            stop
        }
        if("@maybeBool") {  // expect: NOTHING
            stop
        }
        if("@maybeText is 'a'") {  // expect-not: NOTHING
            stop
        }
        if("@maybeText is not 'a'") {  // expect-not: NOTHING
            stop
        }
        step("spell @maybeText backwards the way a child would")  // expect: NOTHING
    }

    on(click, casts) {
        if("there is a @maybeN") {
            step("set @count to @maybeN")  // expect-not: NOTHING
        }
        if("there is a @maybeN") {
            step("set @count to @maybeN")  // expect-not: NOTHING
        }
        if("there is no @maybeN") {
            step("set @draft to 'none'")
        }
        else {
            step("set @count to @maybeN")  // expect-not: NOTHING
        }
        if("there is no @maybeN") {
            step("set @draft to 'none'")
        }
        elseIf("@flag") {
            step("set @count to @maybeN")  // expect-not: NOTHING
        }
        if("there is a @maybeN and @maybeN is above 3") {  // expect-not: NOTHING
            stop
        }
        if("there is a @maybeN or @maybeN is above 3") {  // expect: NOTHING
            stop
        }
        if("@items is empty") {
            stop
        }
        step("set @count to the highest @id in @items")  // expect-not: NOTHING
        if("there is no @maybeN") {
            stop
        }
        step("set @count to @maybeN")  // expect-not: NOTHING
    }

    on(click, ends) {
        if("there is no @maybeN") {
            stop
        }
        step("set @count to @maybeN")  // expect-not: NOTHING
        step("set @maybeN to nothing")
        step("set @count to @maybeN")  // expect: NOTHING
    }

    on(click, elvis) {
        if("there is no @maybeN") {
            stop
        }
        if("@flag") {
            step("clear @maybeN")
        }
        step("set @count to @maybeN")  // expect: NOTHING
        step("set @count to @maybeN, or 0 when there is none")  // expect-not: NOTHING
        step("set @count to @maybeN, or 'x' when there is none")  // expect: TYPE
        step("set @count to @maybeN, or nothing when there is none")  // expect: NOTHING
        step("set @kept to @maybeN, or nothing when there is none")  // expect-not: NOTHING
    }

    example("counts") {
        click(uses)
        see(count, "0")
    }
}
