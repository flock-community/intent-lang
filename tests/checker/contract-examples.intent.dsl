app(ContractExamples) {
    purpose("The examples in a component's contract: they name its ports and listed elements, and nothing else.")
    language(2)

    choice(Tone, Calm, Loud)

    record(Note) {
        has(title, Text)
        has(tone, Tone, Calm)
    }

    component(Pager, "Pages through a list.", of = T, as = footer) {
        contract {
            param(items, List(T), "the list to show one page at a time")
            param(size, Int, "how many rows a page has", default = 2)
            provides(visible, List(T), "the items on the page that is shown")
            provides(current, Int, "the page that is shown")
            operation(goTo, "shows that page, or the last page when there are fewer") {
                param(page, Int)
            }
            event(pageChanged, Int, "the page that is now shown")
            event(noted, Note, "what was last noted")
            screen {
                text(pageInfo)
                button(previous)
                button(next)
            }
            always {
                see(visible, rows = atMost(size))
                see(visible, listOf(1))  // expect: SYNTAX
                rule("@current is never below 1")  // expect: NOT_YET
            }
            example("everything a contract's example can say") {  // expect-not: NOT_YET
                given(items, listOf(1, 2, 3))
                given(size, 2)
                see(pageChanged, absent)
                click(next)
                see(pageInfo, "Page 2 of 2")
                see(next, disabled)
                see(pageChanged, 2)
                see(pageChanged.body, atLeast(2))
                call(goTo, page = 1)
                see(visible, listOf(1, 2))
                see(visible, rows = 2)
                see(current, 1)
                see(current, atMost(size))
                see(noted, absent)
                see(noted.body.title, "first")
                see(noted.body.tone, "Calm")
            }
            example("a given after another step") {
                given(items, listOf(1, 2, 3))
                click(next)
                given(size, 1)  // expect: GIVEN_FIRST
            }
            example("names that are no port") {
                given(items, listOf(1, 2, 3))
                given(pages, 2)  // expect: UNKNOWN_NAME
                call(jump, page = 2)  // expect: UNKNOWN_NAME
                call(goTo, to = 2)  // expect: UNKNOWN_NAME
                see(total, 3)  // expect: UNKNOWN_NAME
                click(last)  // expect: UNKNOWN_NAME
                see(noted.body.author, "Ada")  // expect: UNKNOWN_NAME
                see(noted.title, "first")  // expect: UNKNOWN_NAME
            }
            example("what the body keeps to itself") {
                given(items, listOf(1, 2, 3))
                see(page, 1)  // expect: SEALED
                see(pageCount, 2)  // expect: SEALED
                call(show, page = 2)  // expect: SEALED
                see(size, 2)  // expect: SEALED
                see(goTo, 1)  // expect: SEALED
            }
            example("given twice") {
                given(items, listOf(1, 2, 3))
                given(items, listOf(1, 2))  // expect: DUPLICATE
            }
            example("given twice") {  // expect: DUPLICATE
                given(items, listOf(1))
                see(current, 1)
            }
            example("no items") {  // expect: BAD_BINDING
                see(current, 1)
            }
            example("a call says every param") {
                given(items, listOf(1, 2, 3))
                call(goTo)  // expect: BAD_BINDING
                call(goTo, page = listOf(1))  // expect: NOT_YET
            }
            example("one type for T") {
                given(items, listOf("a", "b"))  // expect: NOT_YET
                see(current, 1)
            }
            example("plain values only") {
                given(items, listOf(recordOf(title = "x")))  // expect: NOT_YET
                see(current, 1)
            }
            example("a list is given as a list") {
                given(items, 3)  // expect: TYPE
                see(current, 1)
            }
            example("each port in its own way") {
                given(items, listOf(1, 2, 3))
                click(visible)  // expect: STEP
                see(visible, "1")  // expect: STEP
                see(visible, hidden)  // expect: STEP
                see(current, rows = 1)  // expect: STEP
                see(pageChanged, rows = 1)  // expect: STEP
                see(noted, "first")  // expect: STEP
                see(noted.body.title, absent)  // expect: STEP
                see(pageChanged.body.page, 1)  // expect: TYPE
                see(visible, rows = size)  // expect: NOT_YET
            }
        }
        state {
            has(page, Int, 1)
        }
        derive {
            let(pageCount, Int, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, Int, "the smaller of @page and @pageCount")
            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
        }
        screen {
            text(pageInfo, "Page {current} of {pageCount}")
            button(previous, "Previous") {
                enabledWhen("@current is above 1")
            }
            button(next, "Next") {
                enabledWhen("@current is below @pageCount")
            }
        }
        on(click, previous) {
            step("call @show with page = @current - 1")
        }
        on(click, next) {
            step("call @show with page = @current + 1")
        }
        operation(goTo) {
            step("call @show with page = the given @page")
        }
        operation(show) {
            step("set @page to the given @page")
            step("publish @pageChanged with @current")
            step("publish @noted with a @Note with @title = 'first'")
        }
        example("in the body") {  // expect: SYNTAX
            see(pageInfo, "Page 1 of 1")
        }
    }

    component(Board, "Rows of any record, with what the examples' surroundings give it.", of = T) {
        contract {
            param(rows, List(T), "the rows to show")
            param(title, Text, "what stands above them")
            param(since, Date, "the day the board starts", default = date("2026-01-05"))
            provides(count, Int, "how many rows there are")
            provides(first, List(T), "the first row, when there is one")
            provides(shown, Text, "the title as it is shown")
            screen {
                text(heading)
                list(all)
                slot(cells)
            }
            example("what examplesWith gives") {  // expect-not: NOT_YET
                see(heading, "Notes")
                see(count, 2)
                see(first, rows = 1)
                see(all, rows = 2)
                see(title, "one", row = 1, of = all)
            }
            example("a title of its own") {  // expect-not: BAD_BINDING
                given(title, "Mine")
                given(since, date("2026-02-01"))
                see(heading, "Mine")
                see(shown, "Mine")
            }
            example("rows are the host's") {
                given(rows, listOf(1, 2))  // expect: NOT_YET
                see(count, 2)
            }
            example("a provided list of records") {
                see(first, listOf("one"))  // expect: STEP
            }
        }
        derive {
            let(count, Int, "the number of @rows")
            let(first, "the first 1 of @rows")
            let(shown, Text, "@title")
        }
        screen {
            text(heading, "{title}")
            list(all, of = T, is = "@rows") {
                slot(cells, "what each row shows")
            }
        }
        examplesWith {
            has(notes, List(Note)) {
                columns(title)
                row("one")
                row("two")
            }
            set(rows, notes)
            set(title, "Notes")
            fill(cells) {
                text(title)
            }
        }
    }

    component(Lamp, "A light that is on or off.") {
        contract {
            provides(on, Bool, "whether the light is on")
            provides(shown, Text, "what the lamp says")
            screen {
                button(flip)
                text(shown)  // expect: DUPLICATE
            }
            always {
                see(flip, enabled)  // expect-not: SYNTAX
            }
            example("off, then on") {
                see(on, "false")
                click(flip)
                see(on, "true")
            }
        }
        state {
            has(on, Bool, false)
        }
        derive {
            let(shown, Text, "'on' when @on, otherwise 'off'")
        }
        screen {
            button(flip, "Flip")
            text(shown, "{shown}")
        }
        on(click, flip) {
            step("set @on to not @on")
        }
    }

    component(Quiet, "A promise with nothing that proves it.") {
        contract {
            screen {
                text(line)
            }
            always {
                see(line, "still")  // expect: SYNTAX
            }
        }
        screen {
            text(line, "still")
        }
        examplesWith {  // expect: SYNTAX
            has(unused, Int, 0)
        }
    }

    state {
        has(numbers, List(Note)) {
            columns(title)
            row("a")
        }
    }

    screen {
        use(pager, Pager) {
            set(items, numbers)
        }
        use(lamp, Lamp)
        use(quiet, Quiet)
        use(board, Board) {
            set(rows, numbers)
            set(title, "Board")
            fill(cells) {
                text(title)
            }
        }
    }

    example("the app itself") {
        see(pager.pageInfo, "Page 1 of 1")
        see(quiet.line, "still")
        see(board.heading, "Board")
        click(lamp.flip)
    }
}
