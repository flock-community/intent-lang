app(Qualified) {
    purpose("v73: a qualified declared name is the expansion's (intent expand), never an author's.")
    language(3)

    state {
        has(pager.page, Int, 1)  // expect: SYNTAX
        has(count, Int, 0)
    }

    derive {
        let(pager.last, "@count plus 1")  // expect: SYNTAX
    }

    screen {
        button(pager.next, "Next")  // expect: SYNTAX
        text(count)
    }

    on(click, pager.next) {
        step("increase @count by 1")
    }

    example("counting") {
        click(pager.next)
        see(count, 1)
    }
}
