app(Sealed) {
    purpose("Sealed components: a component is known by its contract, and nothing outside it reaches past that.")
    language(2)

    component(Pager, "Pages through a list.", of = T, as = footer) {
        contract {
            param(items, List(T), "the list to show one page at a time")
            param(size, Int, "how many rows a page has", default = 2)
            provides(visible, List(T), "the items on the page that is shown")
            provides(current, Int, "the page that is shown")
            operation(goTo, "shows that page, or the last page when there are fewer") {
                param(page, Int)
            }
            operation(reset, "shows the first page")
            event(pageChanged, Int, "the page that is now shown")
            screen {
                text(pageInfo)
                button(previous)
                button(next)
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
            text(hint, "Use the buttons", as = caption)
            button(previous, "Previous") {
                enabledWhen("@current is above 1")
            }
            button(next, "Next") {
                enabledWhen("@current is below @pageCount")
            }
        }
        on(click, previous) {
            step("call @show with page = @current - 1")  // expect-not: UNSCOPED
        }
        on(click, next) {
            step("call @show with page = @current + 1")
        }
        operation(goTo) {
            step("call @show with page = the given @page")
        }
        operation(reset) {
            step("call @show with page = 1")
        }
        // Not in the contract: the component's own.
        operation(show) {
            step("set @page to the given @page")
            step("publish @pageChanged with @current")
        }
    }

    component(Toast, "A message that stays until it is dismissed.") {
        contract {
            operation(show, "shows the message") {
                param(message, Text)
            }
            screen {
                text(message)
                button(dismiss)
            }
        }
        state {
            has(message, Text, "")
        }
        screen {
            text(message, "{message}") {
                visibleWhen("@message is not empty")
            }
            button(dismiss, "Dismiss") {
                visibleWhen("@message is not empty")
            }
        }
        on(click, dismiss) {
            step("clear @message")
        }
        operation(show) {
            step("set @message to the given @message")
        }
    }

    record(Row) {
        has(label, Text)
    }

    state {
        has(rows, List(Row)) {
            columns(label)
            row("one")
            row("two")
            row("three")
        }
        has(search, Text, "")
        has(turns, Int, 0)
    }

    derive {
        let(found, "the @rows whose @label contains @search")
        let(shownPage, Int, "@pager.current")
        let(lastPage, "@pager.pageCount")  // expect: SEALED
    }

    screen {
        field(search, "Search")
        list(shown, of = Row, is = "@pager.visible") {
            text(label)
        }
        text(where, "Page {pager.current}, turned {turns} times")
        text(inside, "{pager.page}")  // expect: SEALED
        text(peek, is = "@toast.message", as = caption)  // expect: SEALED
        text(given, is = "@pager.size", as = caption)  // expect: SEALED
        button(first, "First") {  // expect: SEALED
            enabledWhen("@pager.page is above 1")
        }
        button(again, "Again")
        button(own, "Own")
        button(none, "None")
        button(bare, "Bare")
        button(named, "Named")
        button(both, "Both")
        button(tell, "Tell")
        button(late, "Late")
        use(pager, Pager) {
            set(items, found)
        }
        use(toast, Toast)
    }

    on(type, search) {
        step("call @pager.reset")
    }

    on(click, first) {
        step("call @toast.show with message = 'First page'")
        step("call @pager.goTo with page = 1")
    }

    on(click, again) {
        step("set @pager.page to 1")  // expect: SEALED
        step("set @toast.message to 'Again'")  // expect: SEALED
        step("increase @pager.current by 1")  // expect: SEALED
    }

    on(click, own) {
        step("call @pager.show with page = 2")  // expect: SEALED
    }

    on(click, none) {
        step("call @pager.turn with page = 2")  // expect: SEALED
    }

    on(click, bare) {
        step("call @toast.show")  // expect: BAD_BINDING
    }

    on(click, named) {
        step("call @toast.show with text = 'Hello'")  // expect: UNKNOWN_NAME
    }

    on(click, both) {
        step("set @turns to 0 and call @pager.goTo with page = 2")  // expect: STEP
    }

    on(click, tell) {
        step("publish @pager.pageChanged with 1")  // expect: SEALED
    }

    // A call of an operation that publishes counts as publishing: nothing but a publish follows it.
    on(click, late) {
        step("call @pager.goTo with page = 2")
        step("set @turns to 0")  // expect: PUBLISH_LAST
    }

    on(click, pager.next) {  // expect: SEALED
        step("increase @turns by 1")
    }

    on(event, pager.pageChanged) {
        step("increase @turns by 1")
        step("call @toast.show with message = 'Page <its body>'")
    }

    on(event, pager.turned) {  // expect: SEALED
        step("increase @turns by 1")
    }

    always {
        see(shown, rows = atMost(2))
        see(pager.hint, shown)  // expect: SEALED
    }

    example("paging") {
        see(pager.pageInfo, "Page 1 of 2")
        click(pager.next)
        see(toast.message, "Page 2")
        see(where, "Page 2, turned 1 times")
        see(pager.hint, "Use the buttons")  // expect: SEALED
        click(toast.dismiss)
        see(toast.message, hidden)
    }
}
