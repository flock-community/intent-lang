app("Storefront") {
    purpose("A small online shop: browse products by category, fill a cart, apply a code and check out.")
    language(2)
    design {
        look("A fresh grocery shop: warm off-white page, white product cards with a hairline border, compact spacing, dark stone text, emerald as the brand for prices and main actions.")
        color(brand, emerald)
        color(neutral, stone)
        color(danger, red)
        font(sans)
        radius(small)
        density(compact)
    }

    component("ProductCard", "The product name in medium weight, the category as a small muted caption, the price large and bold in the brand color, the stock line muted, and the add button full width at the bottom.", as = card)
    component("SummaryLine", "The label on the left and the amount right-aligned; the total line larger and bold.", as = row)

    choice("Category", AllProducts("All"), Fruit, Bakery, Dairy, Drinks)

    record("Product") {
        has("name", Text)
        has("category", Category)
        has("price", Decimal)
        has("stock", Int)
    }

    record("Line") {
        has("name", Text)
        has("qty", Int)
    }

    state {
        has("products", List(Product)) {
            columns(name, category, price, stock)
            row("Apple", Fruit, 0.40, 10)
            row("Banana", Fruit, 0.25, 12)
            row("Sourdough", Bakery, 3.95, 3)
            row("Croissant", Bakery, 1.20, 6)
            row("Cheddar", Dairy, 6.90, 2)
            row("Yoghurt", Dairy, 1.45, 5)
            row("Coffee beans", Drinks, 8.50, 5)
            row("Orange juice", Drinks, 2.75, 4)
        }
        has("category", Category, AllProducts)
        has("cart", List(Line), listOf())
        has("code", Text, "")
        has("appliedCode", Text, "")
        has("codeMessage", Text, "")
        has("ordered", Bool, false)
    }

    derive {
        let("visibleProducts", "the @products whose @category is @category (@AllProducts shows all), in table order")
        let("left", Int, "for a product: its @stock minus the @qty of its line in @cart (its full @stock when it is not in @cart)")
        let("lineTotal", Decimal, "for a line: the @price of the product whose @name is the @name of that line, or 0 when there is none × @qty")
        let("itemCount", "the sum of @qty over @cart")
        let("subtotal", Decimal, "the sum of all line totals")
        let("discount", Decimal, "when @appliedCode is 'FRESH10' and @subtotal is at least 10.00: 10% of @subtotal, rounded to cents; otherwise 0")
        let("total", Decimal, "@subtotal minus @discount")
    }

    screen {
        section("top", as = header) {
            heading("Green Grocer", as = title)
            text("cartCount", "{itemCount} items", as = badge)
        }
        select("category", as = tabs)
        section("body", as = row) {
            look("the products take the remaining width; the cart panel is 20rem wide on the right")
            list("visibleProducts", of = Product, as = cards) {
                section("product", as = ProductCard) {
                    text("name")
                    text("categoryName", is = "the label of @category", as = caption)
                    text("price", is = "@price as money")
                    text("stockLine", "{left} left", as = caption)
                    button("add", "Add to cart", as = primary) {
                        enabledWhen("@left is above 0")
                    }
                }
            }
            section("cartPanel", "Your cart", as = card) {
                list("cart", of = Line, as = menu) {
                    look("each row: the name on the left, then the quantity, the line total and the two icon buttons on the right")
                    text("cartName", is = "@name")
                    text("qty", "× {qty}")
                    text("lineTotal", is = "@lineTotal as money")
                    button("minus", "Remove one", as = icon)
                    button("plus", "Add one", as = icon) {
                        enabledWhen("the product of that line has something @left")
                    }
                }
                text("emptyCart", "Your cart is empty", as = caption) {
                    visibleWhen("@cart is empty")
                }
                section("codeForm", as = row) {
                    field("code", "Discount code")
                    button("apply", "Apply", as = secondary) {
                        enabledWhen("@code is not blank")
                    }
                }
                text("codeMessage", as = caption) {
                    visibleWhen("@codeMessage is not empty")
                }
                section("summary", as = form) {
                    section("subtotalLine", as = SummaryLine) {
                        text("subtotalLabel", "Subtotal")
                        text("subtotalValue", is = "@subtotal as money")
                    }
                    section("discountLine", as = SummaryLine) {
                        visibleWhen("@discount is above 0")
                        text("discountLabel", "Discount")
                        text("discountValue", "-{@discount as money}")
                    }
                    section("totalLine", as = SummaryLine) {
                        text("totalLabel", "Total")
                        text("totalValue", is = "@total as money")
                    }
                }
                button("checkout", "Check out", as = primary) {
                    enabledWhen("@cart is not empty")
                }
            }
        }
        text("orderPlaced", "Thank you! Your order is on its way.", as = toast) {
            visibleWhen("@ordered")
        }
    }

    on(click, add) {
        if("@cart has a line for that product") {
            step("increase its @qty by 1")
        }
        else {
            step("add a @Line with the product's @name and @qty 1 to the end of @cart")
        }
        step("set @ordered to false")
    }

    on(click, plus) {
        step("increase the @qty of that line by 1")
    }

    on(click, minus) {
        step("decrease the @qty of that line by 1; if it is now 0, remove the line from @cart")
    }

    on(click, apply) {
        step("the entered @code is @code, trimmed and in capitals")
        if("the entered @code is 'FRESH10'") {
            step("set @appliedCode to it and @codeMessage to 'Code applied'")
        }
        else {
            step("set @appliedCode to '' and @codeMessage to 'Unknown code'")
        }
        step("clear @code")
    }

    on(click, checkout) {
        step("clear @cart, @appliedCode and @codeMessage")
        step("set @ordered to true")
    }

    on(choose, category) {
        step("set @ordered to false")
    }

    always {
        see(cart, rows = atMost(8))
    }

    example("the shop") {
        see(visibleProducts, rows = 8)
        see(name, "Apple", row = 1, of = visibleProducts)
        see(price, "3.95", row = 3)
        see(stockLine, "2 left", row = 5)
        see(categoryName, "Drinks", row = 7)
        see(cartCount, "0 items")
        see(emptyCart, "Your cart is empty")
        see(totalValue, "0.00")
        see(discountLine, hidden)
        see(checkout, disabled)
        see(apply, disabled)
        snapshot("shop")
    }

    example("categories") {
        choose(Bakery, in = category)
        see(visibleProducts, rows = 2)
        see(name, "Croissant", row = 2, of = visibleProducts)
        choose(AllProducts, in = category)
        see(visibleProducts, rows = 8)
    }

    example("filling the cart") {
        click(add, row = "Sourdough")
        click(add, row = "Sourdough")
        click(add, row = "Apple")
        see(cart, rows = 2)
        see(cartName, "Sourdough", row = 1, of = cart)
        see(qty, "× 2", row = 1)
        see(lineTotal, "7.90", row = 1)
        see(stockLine, "1 left", row = "Sourdough")
        see(cartCount, "3 items")
        see(subtotalValue, "8.30")
        see(emptyCart, hidden)
        click(plus, row = 1)
        see(plus, disabled, row = 1)
        see(add, disabled, row = "Sourdough")
        click(minus, row = 2)
        see(cart, rows = 1)
        snapshot("cart filled")
    }

    example("a discount code") {
        click(add, row = "Coffee beans")
        click(add, row = "Cheddar")
        type(" fresh10 ", into = code)
        click(apply)
        see(codeMessage, "Code applied")
        see(subtotalValue, "15.40")
        see(discountValue, "-1.54")
        see(totalValue, "13.86")
        see(code, "")
        snapshot("discount applied")
        type("free", into = code)
        click(apply)
        see(codeMessage, "Unknown code")
        see(discountLine, hidden)
    }

    example("checking out") {
        click(add, row = "Banana")
        click(checkout)
        see(orderPlaced, "Thank you! Your order is on its way.")
        see(cart, rows = 0)
        see(cartCount, "0 items")
        see(checkout, disabled)
        see(stockLine, "12 left", row = "Banana")
        snapshot("order placed")
        click(add, row = "Apple")
        see(orderPlaced, hidden)
    }
}
