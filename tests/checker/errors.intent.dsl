app("Errors") {
    purpose("Each line marked `expect` must produce that diagnostic.")
    language(2)

    record("Item") {
        has("title", Txt)  // expect: UNKNOWN_NAME
        has("done", Bool)
    }

    record("Row") {
        has("name", Text)
    }

    choice("Color", Red, Green)
    choice("Mood", Happy, Red)  // expect: DUPLICATE

    state {
        has("count", Int, 1.5)  // expect: BAD_BINDING
        has("name", Text)  // expect: SYNTAX
        has("color", Color, Blue)  // expect: BAD_BINDING
        has("items", List(Item), listOf())
        has("label", Int, 0)
        has("random", Text, "")  // expect: RESERVED
        has("rows", List(Row)) {
            columns(name, size)  // expect: UNKNOWN_NAME
            row("a", 1)
        }
        has("pick", Maybe(Text), nothing)
    }

    screen {
        text("count")
        text("count")  // expect: DUPLICATE
        field("label", "Label")  // expect: BAD_BINDING
        button("stop", "Stop")
        select("color")
        select("pick", from = items.done)  // expect: BAD_BINDING
        list("items", of = Item) {
            checkbox("done")
            text("title")
            button("remove", "x")
        }
        text("ghost")  // expect: UNKNOWN_NAME
    }

    on(click, part = "goo") {  // expect: UNKNOWN_NAME
        step("stop the count")
    }

    on(toggle, stop) {  // expect: BAD_BINDING
        step("stop")
    }

    example("bad steps") {
        click(count)  // expect: STEP  // expect: UNKNOWN_NAME
        see(nope, 3)  // expect: UNKNOWN_NAME
        choose(Purple, in = color)  // expect: UNKNOWN_NAME
        choose("Red", in = color)  // expect: STEP
        click(remove)  // expect: STEP
        toggle(done, row = 1)
        wait(3s)  // expect: STEP
    }

    always {
        see(x, atLeast(0), every = nothing)  // expect: UNKNOWN_NAME
        see(price, atLeast(0), every = items)  // expect: UNKNOWN_NAME
    }
}
