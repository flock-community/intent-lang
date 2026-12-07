app("OrderLines") {
    purpose("Orders with their lines. Each order shows its total; a line is chosen into a drawer to change its quantity.")
    purpose("A line's id is unique only within its order, so the chosen line is the chosen order's line with the chosen id.")
    purpose("Removing an order removes its lines with it.")
    language(2)
    record("Line") {
        has("id", Int)
        has("product", Text)
        has("qty", Int)
        has("price", Decimal)
    }

    record("Order") {
        has("id", Int)
        has("customer", Text)
        has("lines", List(Line), listOf())
    }

    state {
        stored("orders", List(Order)) {
            columns(id, customer, lines)
            row(1, "Ann", listOf(recordOf(id = 1, product = "Tea", qty = 3, price = 3.50), recordOf(id = 2, product = "Mug", qty = 1, price = 8.00)))
            row(2, "Bob", listOf(recordOf(id = 1, product = "Coffee", qty = 1, price = 6.25)))
        }
        has("chosenOrder", Maybe(Int), nothing)
        has("chosenLine", Maybe(Int), nothing)
    }

    derive {
        let("chosenOrderRow", "the order in @orders whose @id is @chosenOrder")
        let("chosenLineRow", "the line in @chosenOrderRow's @lines whose @id is @chosenLine")
    }

    screen {
        heading("Orders")
        list("orders", of = Order, as = cards) {
            text("customer")
            text("total", "€ {the sum of @qty times @price over its @lines as money}")
            list("lines", of = Line, as = menu) {
                text("product")
                text("qty")
                button("pick", "Edit")
            }
            button("removeOrder", "Remove order")
        }
        text("lineCount", "Lines: {the number of @orders's @lines}")
        section("editor", "Edit line", as = drawer) {
            visibleWhen("there is a @chosenLineRow")
            text("editing", "{@chosenLineRow's @product} × {@chosenLineRow's @qty}")
            button("less", "−1") {
                enabledWhen("@chosenLineRow's @qty is above 1")
            }
            button("more", "+1")
            button("close", "Done")
        }
    }

    on(click, pick) {
        step("set @chosenOrder to the @id of that order")
        step("set @chosenLine to the @id of that line")
    }

    on(click, more) {
        if("there is no order in @orders whose @id is @chosenOrder") {
            stop
        }
        if("there is no line in that order's @lines whose @id is @chosenLine") {
            stop
        }
        step("increase the @qty of that line by 1")
    }

    on(click, less) {
        if("there is no order in @orders whose @id is @chosenOrder") {
            stop
        }
        if("there is no line in that order's @lines whose @id is @chosenLine") {
            stop
        }
        if("the @qty of that line is above 1") {
            step("decrease the @qty of that line by 1")
        }
    }

    on(click, close) {
        step("set @chosenOrder to nothing")
        step("set @chosenLine to nothing")
    }

    on(click, removeOrder) {
        if("@chosenOrder is the @id of that order") {
            step("set @chosenOrder to nothing")
            step("set @chosenLine to nothing")
        }
        step("remove that order from @orders")
    }

    always {
        see(qty, atLeast(1), every = lines)
        rule("a @Line's @price never changes")
    }

    example("totals per order") {
        see(orders, rows = 2)
        see(lines, rows = 2, row = 1)
        see(product, "Mug", row = 2, inRow = 1)
        see(total, "€ 18.50", row = 1)
        see(total, "€ 6.25", row = 2)
        see(lineCount, "Lines: 3")
        see(editor, hidden)
    }

    example("changing the quantity of a chosen line") {
        click(pick, row = 2, inRow = 1)
        see(editing, "Mug × 1")
        see(less, disabled)
        click(more)
        see(editing, "Mug × 2")
        see(qty, "2", row = 2, inRow = 1)
        see(total, "€ 26.50", row = 1)
        see(less, enabled)
        click(less)
        see(qty, "1", row = 2, inRow = 1)
    }

    example("the chosen line is the chosen order's line") {
        click(pick, row = "Coffee", inRow = "Bob")
        see(editing, "Coffee × 1")
        click(more)
        see(qty, "2", row = 1, inRow = 2)
        see(qty, "3", row = 1, inRow = 1)
        see(total, "€ 12.50", row = 2)
        see(total, "€ 18.50", row = 1)
        click(close)
        see(editor, hidden)
    }

    example("removing an order removes its lines") {
        click(pick, row = 1, inRow = 1)
        see(editing, "Tea × 3")
        click(removeOrder, row = 1)
        see(orders, rows = 1)
        see(customer, "Bob", row = 1)
        see(lines, rows = 1, row = 1)
        see(lineCount, "Lines: 1")
        see(editor, hidden)
    }

    example("removing another order keeps the chosen line") {
        click(pick, row = 1, inRow = 2)
        click(removeOrder, row = 1)
        see(editing, "Coffee × 1")
        click(more)
        see(qty, "2", row = 1, inRow = 1)
    }
}
