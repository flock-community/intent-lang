contract(std.pager, of = T) {
    purpose("One page of a long list at a time, with the page that is shown, a way to ask for a page, and previous and next.")
    language(3)

    param(items, List(T), "the list to show one page at a time: a state or derived list")
    param(size, Int, "how many rows a page has", default = 5)
    provides(visible, List(T), "the items on the page that is shown")
    provides(current, Int, "the number of the page that is shown: never before the first page and never past the last")
    operation(goTo, "shows that page: the first page for a number below 1, and the last page when there are fewer") {
        param(page, Int)
    }
    screen {
        text(pageInfo)
        button(previous)
        button(next)
    }
    always {
        see(visible, rows = atMost(size))
    }
    example("the first page") {
        given(items, listOf(1, 2, 3, 4, 5))
        given(size, 2)
        see(pageInfo, "Page 1 of 3")
        see(visible, listOf(1, 2))
        see(current, 1)
        see(previous, disabled)
        see(next, enabled)
    }
    example("next and previous stop at the ends") {
        given(items, listOf(1, 2, 3, 4, 5))
        given(size, 2)
        click(next)
        click(next)
        see(pageInfo, "Page 3 of 3")
        see(visible, listOf(5))
        see(next, disabled)
        click(previous)
        click(previous)
        see(current, 1)
        see(previous, disabled)
    }
    example("never past the last page") {
        given(items, listOf(1, 2, 3))
        given(size, 2)
        click(next)
        see(pageInfo, "Page 2 of 2")
        see(next, disabled)
        call(goTo, page = 1)
        see(visible, listOf(1, 2))
        see(current, 1)
    }
    example("goTo beyond the last page shows the last page") {
        given(items, listOf(1, 2, 3))
        given(size, 2)
        call(goTo, page = 9)
        see(current, 2)
        see(pageInfo, "Page 2 of 2")
        see(visible, listOf(3))
        see(next, disabled)
    }
    example("goTo below the first page shows the first page") {
        given(items, listOf(1, 2, 3))
        given(size, 2)
        click(next)
        call(goTo, page = 0)
        see(current, 1)
        see(pageInfo, "Page 1 of 2")
        see(previous, disabled)
    }
    example("an empty list has one page") {
        given(items, listOf())
        see(pageInfo, "Page 1 of 1")
        see(visible, rows = 0)
        see(previous, disabled)
        see(next, disabled)
    }
}
