bundle(std.list) {
    purpose("Showing long lists in pieces.")
    language(3)

    component(Pager, "The page info on the left; the previous and next buttons on the right.", of = T, as = footer) {
        implements(std.pager)
        state {
            has(page, Int, 1)  // the page asked for; @current is the page shown
        }
        derive {
            let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
            let(current, "@page, but at least 1 and at most @pageCount")  // never before the first page or past the last, also when @items gets shorter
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
