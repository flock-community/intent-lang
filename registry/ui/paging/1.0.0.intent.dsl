bundle(ui.paging) {
    purpose("Paging a long list with its controls in one row.")
    language(2)

    component(Pager, "Previous, the page info and next side by side, in that order.", of = T, as = row) {
        implements(std.pager)
        state {
            has(first, Int, 1)  // the position of the first row asked for; @current is the page that row is on
        }
        derive {
            let(pageCount, "the number of @items divided by @size, rounded up, but at least 1")
            let(asked, "(@first - 1) divided by @size, rounded down, plus 1")
            let(current, "@asked, but at least 1 and at most @pageCount")  // never before the first page or past the last, also when @items gets shorter
            let(visible, "the @items from position (@current - 1) × @size + 1 on, at most @size of them")
        }
        screen {
            button(previous, "Previous", as = secondary) {
                enabledWhen("@current is above 1")
            }
            text(pageInfo, "Page {current} of {pageCount}")
            button(next, "Next", as = secondary) {
                enabledWhen("@current is below @pageCount")
            }
        }
        operation(goTo) {
            step("set @first to (the given @page - 1) × @size + 1")
        }
        on(click, previous) {
            step("set @first to (@current - 2) × @size + 1")
        }
        on(click, next) {
            step("set @first to @current × @size + 1")
        }
    }
}
