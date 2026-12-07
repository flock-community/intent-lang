app("StructureChecks") {
    purpose("if / else / answer / stop / for each: misplaced or unreachable steps are errors, prose control words a hint.")
    language(2)

    record("Row") {
        has("id", Int)
    }

    state {
        has("count", Int, 0)
        has("rows", List(Row), listOf())
    }

    screen {
        text("count")
        button("up", "+")
        button("down", "-")
        button("clear", "Clear")
        button("nuke", "Nuke")
        button("loops", "Loops")
    }

    on(click, up) {
        if("@count is 3") {
            stop
            step("set @count to 0")  // expect: UNREACHABLE
        }
        else {
            step("increase @count by 1")
        }
        answer("200 with @count")  // expect: STEP
    }

    on(click, down) {
        step("if @count is 0, do nothing and stop")  // expect: UNSTRUCTURED
        step("decrease @count by 1")
    }

    on(click, clear) {
        forEach("row", in = rows, whose = "@id is above 0") {
            step("remove @row from @rows")
        }
    }

    on(click, loops) {
        forEach("count", in = rows) {  // expect: DUPLICATE
            step("remove @count from @rows")
        }
        forEach("one", in = count) {  // expect: TYPE
            step("set @count to 0")
        }
        step("set @count to @row.id")  // expect: UNKNOWN_NAME
    }

    on(click, nuke) {
        forEach("row", in = rows) {  // expect: SYNTAX
        }
        stop
    }

    example("up") {
        click(up)
        see(count, 1)
    }
}
