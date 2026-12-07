app("Shop") {
    purpose("A small shop: put products in the cart and see deals, discount and total.")
    language(2)
    record("Product") {
        has("name", Text)
        has("price", Decimal)
        has("stock", Int)
    }

    record("Line") {
        has("name", Text)
        has("qty", Int)
    }

    state {
        has("products", List(Product)) {
            columns(name, price, stock)
            row("Apple", 0.40, 10)
            row("Bread", 2.35, 3)
            row("Cheese", 6.90, 2)
            row("Coffee", 8.50, 5)
        }
        has("cart", List(Line), listOf())
        has("code", Text, "")
        has("appliedCode", Text, "")
        has("codeMessage", Text, "")
    }

    derive {
        let("left", Int, "for a product: its @stock minus the @qty of its line in @cart (its full @stock when it is not in @cart)")
        let("lineTotal", Decimal, "for a line: @price of the product whose @name is the @name of that line, or 0 when there is none × the number of items paid for; for Apple every third apple is free, so you pay for @qty minus (@qty divided by 3, rounded down); for other @products you pay for @qty")
        let("subtotal", Decimal, "sum of all line totals")
        let("discount", Decimal, "when @appliedCode is 'SAVE10' and @subtotal is at least 20.00: 10% of @subtotal, rounded to cents; when @appliedCode is 'FIVER' and @subtotal is at least 30.00: 5.00; otherwise 0")
        let("total", Decimal, "@subtotal minus @discount")
    }

    screen {
        heading("Products")
        list("products", of = Product) {
            text("name")
            text("price", is = "@price as money")
            text("left", "{left} left")
            button("add", "Add") {
                enabledWhen("@left is above 0")
            }
        }
        heading("Cart")
        list("cart", of = Line) {
            text("cartName", is = "@name")
            text("qty", "× {qty}")
            text("lineTotal", is = "@lineTotal as money")
            button("plus", "+") {
                enabledWhen("the product of that line has something @left")
            }
            button("minus", "−")
        }
        text("empty", "Your cart is empty") {
            visibleWhen("@cart is empty")
        }
        field("code", "Discount code")
        button("apply", "Apply") {
            enabledWhen("@code is not blank")
        }
        text("codeMessage")
        text("subtotalLine", "Subtotal {@subtotal as money}")
        text("discountLine", "Discount -{@discount as money}") {
            visibleWhen("@discount is above 0")
        }
        text("totalLine", "Total {@total as money}")
    }

    on(click, add) {
        if("@cart has a line for that product") {
            step("increase its @qty by 1")
        }
        else {
            step("add a @Line with the product's @name and @qty 1 to the end of @cart")
        }
    }

    on(click, plus) {
        step("increase the @qty of that line by 1")
    }

    on(click, minus) {
        step("decrease the @qty of that line by 1; if it is now 0, remove the line from @cart")
    }

    on(click, apply) {
        step("the entered @code is @code, trimmed and in capitals")
        if("the entered @code is 'SAVE10' or 'FIVER'") {
            step("set @appliedCode to it and @codeMessage to 'Code applied'")
        }
        else {
            step("set @appliedCode to '' and @codeMessage to 'Unknown code'")
        }
        step("clear @code")
    }

    always {
        see(left, atLeast(0), every = products)
        see(qty, atLeast(1), every = cart)
    }

    example("the shop at the start") {
        see(products, rows = 4)
        see(name, "Coffee", row = 4, of = products)
        see(left, "10 left", row = 1, of = products)
        see(price, "2.35", row = 2)
        see(empty, "Your cart is empty")
        see(subtotalLine, "Subtotal 0.00")
        see(totalLine, "Total 0.00")
        see(discountLine, hidden)
        see(apply, disabled)
        see(codeMessage, "")
    }

    example("adding to the cart") {
        click(add, row = 2)
        click(add, row = 2)
        see(cart, rows = 1)
        see(cartName, "Bread", row = 1, of = cart)
        see(qty, "× 2", row = 1)
        see(lineTotal, "4.70", row = 1)
        see(left, "1 left", row = 2)
        click(add, row = 1)
        see(cart, rows = 2)
        see(cartName, "Apple", row = 2, of = cart)
        see(empty, hidden)
        see(subtotalLine, "Subtotal 5.10")
    }

    example("stock runs out") {
        click(add, row = 3)
        click(add, row = 3)
        see(add, disabled, row = 3)
        see(left, "0 left", row = 3)
        see(plus, disabled, row = 1)
        click(minus, row = 1)
        see(add, enabled, row = 3)
        see(plus, enabled, row = 1)
        see(qty, "× 1", row = 1)
    }

    example("three apples for the price of two") {
        click(add, row = 1)
        click(add, row = 1)
        click(add, row = 1)
        see(lineTotal, "0.80", row = 1)
        click(plus, row = 1)
        see(lineTotal, "1.20", row = 1)
        click(plus, row = 1)
        click(plus, row = 1)
        see(qty, "× 6", row = 1)
        see(lineTotal, "1.60", row = 1)
    }

    example("save ten percent") {
        click(add, row = 4)
        click(add, row = 4)
        click(add, row = 4)
        type(" save10 ", into = code)
        click(apply)
        see(codeMessage, "Code applied")
        see(code, "")
        see(discountLine, "Discount -2.55")
        see(totalLine, "Total 22.95")
        type("bogus", into = code)
        click(apply)
        see(codeMessage, "Unknown code")
        see(discountLine, hidden)
        see(totalLine, "Total 25.50")
    }

    example("discount rounds to cents") {
        click(add, row = 2)
        click(add, row = 2)
        click(add, row = 2)
        click(add, row = 4)
        click(add, row = 4)
        type("SAVE10", into = code)
        click(apply)
        see(subtotalLine, "Subtotal 24.05")
        see(discountLine, "Discount -2.41")
        see(totalLine, "Total 21.64")
    }

    example("fiver needs thirty") {
        click(add, row = 4)
        click(add, row = 4)
        click(add, row = 4)
        type("fiver", into = code)
        click(apply)
        see(codeMessage, "Code applied")
        see(discountLine, hidden)
        see(totalLine, "Total 25.50")
        click(add, row = 4)
        see(discountLine, "Discount -5.00")
        see(totalLine, "Total 29.00")
    }

    example("the last minus removes the line") {
        click(add, row = 2)
        click(minus, row = 1)
        see(cart, rows = 0)
        see(empty, shown)
    }
}
