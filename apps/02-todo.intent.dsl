app("Todo") {
    purpose("A short list of things to do today.")
    language(2)
    record("Item") {
        has("title", Text)
        has("done", Bool, false)
    }

    choice("Filter", All, Open, Finished)

    state {
        has("items", List(Item), listOf())
        has("draft", Text, "")
        has("filter", Filter, All)
    }

    derive {
        let("shown", "the @items that match @filter: @All shows every item, @Open the @items not @done, @Finished the @items that are @done")
    }

    screen {
        heading("Today")
        field("draft", "New item")
        button("add", "Add") {
            enabledWhen("@draft is not blank")
        }
        select("filter", "Show")
        list("shown", of = Item) {
            checkbox("done")
            text("title")
            button("remove", "Delete")
        }
        text("empty", "Nothing here") {
            visibleWhen("@shown is empty")
        }
        text("remaining", "{number of @items not @done} left")
    }

    on(click, add) {
        if("no item in @items has the same @title as @draft (both trimmed, ignoring case)") {
            step("add an @Item with @title = @draft trimmed to the end of @items")
        }
        step("clear @draft")
    }

    on(click, remove) {
        step("remove that item from @items")
    }

    example("adding an item") {
        type("  Milk ", into = draft)
        click(add)
        see(shown, rows = 1)
        see(title, "Milk", row = 1)
        see(draft, "")
        see(remaining, "1 left")
    }

    example("blank drafts cannot be added") {
        see(add, disabled)
        type("   ", into = draft)
        see(add, disabled)
        type("Eggs", into = draft)
        see(add, enabled)
    }

    example("duplicates are ignored") {
        type("Milk", into = draft)
        click(add)
        type("milk", into = draft)
        click(add)
        see(shown, rows = 1)
        see(draft, "")
    }

    example("finishing and filtering") {
        type("Milk", into = draft)
        click(add)
        type("Bread", into = draft)
        click(add)
        toggle(done, row = 1)
        see(done, checked, row = 1)
        see(remaining, "1 left")
        choose(Open, in = filter)
        see(shown, rows = 1)
        see(title, "Bread", row = 1)
        choose(Finished, in = filter)
        see(title, "Milk", row = 1)
        see(filter, Finished)
    }

    example("removing and the empty message") {
        see(empty, "Nothing here")
        type("Milk", into = draft)
        click(add)
        see(empty, hidden)
        click(remove, row = 1)
        see(shown, rows = 0)
        see(empty, shown)
        see(remaining, "0 left")
    }
}
