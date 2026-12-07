bundle(std.list) {
    purpose("Showing long lists in pieces.")
    language(2)

    component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
        contract {
            param(items, List(T), "the list to show one page at a time: a state or derived list")
            param(size, Int, "how many rows a page has", default = 5)
            provides(visible, List(T), "the items on the page that is shown")
            provides(current, Int, "the number of the page that is shown: never past the last page")
            operation(goTo, "shows that page, or the last page when there are fewer") {
                param(page, Int)
            }
            screen {
                text(pageInfo)
                button(previous)
                button(next)
            }
        }
        state {
            has(page, Int, 1)  // the page asked for; @current is the page shown
        }
        derive {
            let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, "the smaller of @page and @pageCount")  // never past the last page, also when @items gets shorter
            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
        }
        screen {
            text(pageInfo, "Page {current} of {pageCount}")
            button(previous, "Previous", as = secondary) {
                enabledWhen("@current is above 1")
            }
            button(next, "Next", as = secondary) {
                enabledWhen("@current is below @pageCount")
            }
        }
        operation(goTo) {
            step("set @page to the given @page")
        }
        on(click, previous) {
            step("set @page to @current - 1")
        }
        on(click, next) {
            step("set @page to @current + 1")
        }
    }
}
