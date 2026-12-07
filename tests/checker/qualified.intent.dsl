app("Qualified") {
    purpose("v73: a qualified declared name is the expansion's (intent expand), never an author's.")
    language(2)

    state {
        has("pager.page", Int, 1)  // expect: SYNTAX
        has("count", Int, 0)
    }

    derive {
        let("pager.last", "@count plus 1")  // expect: SYNTAX
    }

    screen {
        button("pager.next", "Next")  // expect: SYNTAX
        text("count")
    }

    on(click, part = "pager.next") {
        step("increase @count by 1")
    }

    example("counting") {
        click(part = "pager.next")
        see(count, 1)
    }
}
