app(ContractHosts) {
    purpose("Components whose contracts hold examples: each runs them in a host app the compiler writes.")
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
            operation(note, "notes something") {
                param(title, Text)
                param(tone, Tone)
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
                see(current, atLeast(1))
            }
            example("everything a contract's example can say") {  // expect-not: NOT_YET
                given(items, listOf("a", "b", "c"))
                given(size, 2)
                see(pageChanged, absent)
                see(previous, disabled)
                click(next)
                see(pageInfo, "Page 2 of 2")
                see(next, disabled)
                see(pageChanged, 2)
                see(pageChanged.body, atLeast(2))
                call(goTo, page = 1)
                see(visible, listOf("a", "b"))
                see(visible, rows = 2)
                see(current, 1)
                see(current, atMost(size))
                see(noted, absent)
                call(note, title = "first", tone = Loud)
                see(noted.body.title, "first")
                see(noted.body.tone, "Loud")
            }
            example("the default size, and no items") {
                given(items, listOf())
                see(pageInfo, "Page 1 of 1")
                see(visible, rows = 0)
            }
            example("what the host cannot check") {
                given(items, listOf("a"))
                see(pageInfo, rows = 2)  // expect: STEP
                type("x", into = next)  // expect: STEP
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
        operation(note) {
            step("publish @noted with a @Note with @title = the given @title and @tone = the given @tone")
        }
        operation(show) {
            step("set @page to the given @page")
            step("publish @pageChanged with @current")
        }
    }

    component(Board, "Rows of any record, with what the examples' surroundings give it.", of = T) {
        contract {
            param(rows, List(T), "the rows to show")
            param(title, Text, "what stands above them")
            param(since, Date, "the day the board starts", default = date("2026-01-05"))
            provides(count, Int, "how many rows there are")
            provides(top, List(T), "the first row, when there is one")
            screen {
                text(heading)
                text(started)
                list(all)
                slot(cells)
            }
            example("what examplesWith gives") {  // expect-not: NOT_YET
                see(heading, "Notes")
                see(count, 2)
                see(top, rows = 1)
                see(tone, "Calm", row = 1, of = top)
                see(all, rows = 2)
                see(title, "one", row = 1, of = all)
            }
            example("a title and a day of its own") {  // expect-not: BAD_BINDING
                given(title, "Mine")
                given(since, date("2026-02-01"))
                see(heading, "Mine")
                see(started, "2026-02-01")
            }
        }
        derive {
            let(count, Int, "the number of @rows")
            let(top, "the first 1 of @rows")
        }
        screen {
            text(heading, "{title}")
            text(started, "{since}")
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
        see(pager.next, disabled)
        see(pager.previous, disabled)
        see(board.heading, "Board")
        see(board.all, rows = 1)
        see(title, "a", row = 1, of = board.all)
        see(board.started, "2026-01-05")
    }
}
