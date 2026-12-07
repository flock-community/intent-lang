app("AdminDemo") {
    purpose("Proves ui.admin: its design, a StatCard and an EmptyState.")
    language(2)

    import(ui.admin)

    state {
        has("count", Int, 3)
    }

    screen {
        section("stat", as = StatCard) {
            text("statLabel", "Open")
            text("statValue", is = "@count")
        }
        button("clear", "Clear")
        section("empty", as = EmptyState) {
            visibleWhen("@count is 0")
            text("nothingTitle", "Nothing open")
            text("nothingHint", "New items show up here.")
        }
    }

    on(click, clear) {
        step("set @count to 0")
    }

    example("a stat and the empty state") {
        see(statValue, "3")
        see(empty, hidden)
        click(clear)
        see(statValue, "0")
        see(nothingTitle, "Nothing open")
        see(nothingHint, "New items show up here.")
    }
}
