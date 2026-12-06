app(Layout) {
    purpose("Layout words: where an element sits and the share of the width it takes; closed sets, one of each.")
    language(2)
    state {
        has(open, Bool, false)
        has(name, Text, "")
    }
    screen {
        section(bar, as = toolbar) {
            align(between)  // expect-not: SYNTAX
            heading("People")
            button(add, "Add")
        }
        section(ask, as = dialog) {
            visibleWhen("@open")
            width(narrow)  // expect-not: UNKNOWN_NAME
            width(wide)  // expect: DUPLICATE
            field(name, "Name") {
                width(full)
            }
            button(save, "Save", as = primary) {
                align(end)
            }
        }
        text(hint, "Nothing yet") {
            align(center)
            align(start)  // expect: DUPLICATE
        }
        text(more, "More") {
            align(sideways)  // expect: UNKNOWN_NAME
            width(huge)  // expect: UNKNOWN_NAME
        }
        button(close, "Close") {
            align(between)  // expect: SYNTAX
        }
    }
    on(click, add) {
        step("set @open to true")
    }
    on(click, save) {
        step("set @open to false")
    }
    on(click, close) {
        step("set @open to false")
    }
    example("opening and closing") {
        see(hint, "Nothing yet")
        see(more, "More")
        click(add)
        see(ask, shown)
        type("Ann", into = name)
        click(save)
        see(ask, hidden)
        click(close)
    }
}
