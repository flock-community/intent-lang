app("Stock") {
    purpose("Items in stock: each shows how many are left, and its tone says whether that is fine, low or none.")
    language(2)

    record("Item") {
        has("id", Int)
        has("name", Text)
        has("left", Int)
    }

    state {
        has("items", List(Item)) {
            columns(id, name, left)
            row(1, "Paper", 6)
            row(2, "Pens", 1)
        }
    }

    screen {
        heading("Stock")
        list("items", of = Item) {
            text("name")
            text("level", "{left} left", as = badge) {
                tone(danger, when = "@left is 0")
                tone(warning, when = "@left is below 5")
                tone(success)
            }
            button("sell", "Sell one", as = secondary) {
                enabledWhen("@left is above 0")
            }
            button("restock", "Restock 5", as = primary)
        }
    }

    on(click, sell) {
        step("decrease the @left of that item by 1")
    }

    on(click, restock) {
        step("increase the @left of that item by 5")
    }

    example("tones follow what is left") {
        see(name, "Paper", row = 1)
        see(level, "6 left", row = 1)
        see(level, tone = success, row = 1)
        see(level, tone = warning, row = 2)
        click(sell, row = 2)
        see(level, "0 left", row = 2)
        see(level, tone = danger, row = 2)
        see(sell, disabled, row = 2)
        click(restock, row = 2)
        see(level, tone = success, row = 2)
    }
}
