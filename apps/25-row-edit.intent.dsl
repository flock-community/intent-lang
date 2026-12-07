app("InlineEdit") {
    purpose("Edit a row's title in place: a field inside a list row changes that row's item.")
    language(2)
    design {
        look("A calm, modern list. White surfaces on a light neutral background, one brand color, muted secondary text.")
        color(brand, indigo)
        color(neutral, slate)
        font(sans)
        radius(large)
    }

    record("Item") {
        has("id", Int)
        has("title", Text)
    }

    state {
        has("items", List(Item)) {
            columns(id, title)
            row(1, "Milk")
            row(2, "Bread")
        }
    }

    screen {
        heading("Shopping")
        list("items", of = Item, as = table) {
            text("id", "#{id}")
            field("title")
            button("remove", "Delete")
        }
        text("empty", "Nothing here.") {
            visibleWhen("@items is empty")
        }
    }

    on(click, remove) {
        step("remove that item from @items")
    }

    example("editing a row") {
        see(title, "Milk", row = 1)
        see(id, "#1", row = 1)
        type("Oat milk", into = title, row = 1)
        see(title, "Oat milk", row = 1)
        see(title, "Bread", row = 2)
    }

    example("removing a row") {
        click(remove, row = 1)
        see(items, rows = 1)
        see(title, "Bread", row = 1)
        click(remove, row = 1)
        see(empty, shown)
    }
}
