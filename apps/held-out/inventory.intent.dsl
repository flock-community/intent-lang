app("Inventory") {
    purpose("The parts warehouse of a small bike shop: see every part and its stock, spot what needs reordering, receive and pick stock, and keep a short history of movements.")
    language(2)

    import(ui.admin)
    import(std.list)
    import(std.feedback)

    choice("Category", Brakes, Cables, Drivetrain, Lighting, Tyres)
    choice("CategoryFilter",
        AllCategories("All categories"),
        OnlyBrakes("Brakes"),
        OnlyCables("Cables"),
        OnlyDrivetrain("Drivetrain"),
        OnlyLighting("Lighting"),
        OnlyTyres("Tyres")
    )
    choice("SortOrder", ByName("Name"), ByStock("Stock (lowest first)"))
    choice("Direction", In, Out)

    record("Part") {
        has("name", Text)
        has("sku", Text)
        has("category", Category)
        has("stock", Int, 0)
        has("reorderLevel", Int, 0)
    }

    record("Movement") {
        has("part", Text)  // the name of the part that moved
        has("quantity", Int)
        has("direction", Direction)
    }

    component("LowBadge", "Tinted in the danger colour: danger text on a light danger background.", as = badge)
    component("DirectionBadge", "Tinted per value: In in success, Out in warning.", as = badge)

    state {
        has("parts", List(Part)) {
            columns(name, sku, category, stock, reorderLevel)
            row("Brake pads (disc)", "BRK-001", Brakes, 24, 10)
            row("Brake cable", "CBL-002", Cables, 4, 8)
            row("Chain 11-speed", "DRV-003", Drivetrain, 12, 6)
            row("Cassette 11-32", "DRV-004", Drivetrain, 3, 3)
            row("Inner tube 700x28", "TYR-005", Tyres, 40, 15)
            row("Tyre 700x28", "TYR-006", Tyres, 9, 6)
            row("Front light", "LGT-007", Lighting, 0, 4)
            row("Rear light", "LGT-008", Lighting, 7, 4)
            row("Shift cable", "CBL-009", Cables, 18, 8)
            row("Brake rotor 160mm", "BRK-010", Brakes, 5, 4)
            row("Chainring 44T", "DRV-011", Drivetrain, 2, 2)
            row("Tyre levers", "TYR-012", Tyres, 30, 10)
            row("Brake fluid", "BRK-013", Brakes, 6, 3)
            row("Cable housing", "CBL-014", Cables, 11, 5)
        }
        has("history", List(Movement), listOf())  // newest first, at most 8
        has("search", Text, "")
        has("category", CategoryFilter, AllCategories)
        has("sortBy", SortOrder, ByName)
        has("partChoice", Text, "Brake pads (disc)")
        has("amount", Text, "")
    }

    derive {
        let("matching", "the @parts whose @name or @sku contains @search, trimmed, ignoring case (a blank @search matches every part), and whose @category matches @category (@AllCategories matches every part, @OnlyBrakes matches @Brakes, and so on); when @sortBy is @ByName they are sorted by @name, A to Z; when @sortBy is @ByStock they are sorted by @stock, lowest first, and @parts with equal @stock by @name, A to Z")
        let("lowCount", "the number of @parts whose @stock is at most their @reorderLevel")
        let("partTotal", "the number of @parts")
        let("partsByName", "the @parts sorted by @name, A to Z")
        let("quantity", "@amount read as a whole number (Fmt.parseInt); 'not a number' when it is not a whole number")
    }

    screen {
        section("top", as = header) {
            section("titleBlock") {
                heading("Bike shop warehouse")
                text("subtitle", "Parts, stock levels and movements", as = caption)
            }
        }
        section("stats", as = grid) {
            section("lowStat", as = StatCard) {
                look("The number is in the danger colour when it is above 0.")
                text("lowLabel", "At or below reorder level")
                text("lowValue", "{lowCount}")
            }
            section("totalStat", as = StatCard) {
                text("totalLabel", "Parts")
                text("totalValue", "{partTotal}")
            }
        }
        section("stockCard", as = card) {
            section("filters", as = toolbar) {
                field("search", "Search name or SKU", as = search)
                select("category", "Category", as = dropdown)
                select("sortBy", "Sort by", as = segmented)
            }
            list("shown", of = Part, is = "@pager.visible", as = table) {
                visibleWhen("@matching is not empty")
                look("Column headers: Part, SKU, Category, In stock, Reorder at, and an empty last header. A row whose stock is at or below its reorder level has a light danger background and its stock number in semibold danger colour.")
                text("name")
                text("sku", as = code)
                text("partCategory", is = "@category")
                text("stock")
                text("reorderLevel")
                text("lowFlag", "Reorder", as = LowBadge) {
                    visibleWhen("that part's @stock is at most its @reorderLevel")
                }
            }
            section("noMatches", as = EmptyState) {
                visibleWhen("@matching is empty")
                text("emptyTitle", "No parts found")
                text("emptyHint", "Try another search or category.")
            }
            section("paging") {
                visibleWhen("@matching is not empty")
                use("pager", Pager) {
                    set(items, matching)
                    set(size, 6)
                }
            }
        }
        section("moveCard", "Move stock", as = card) {
            section("moveForm", as = form) {
                select("partChoice", "Part", from = partsByName.name)
                field("amount", "Quantity")
                button("receive", "Receive", as = primary)
                button("pick", "Pick for order", as = secondary)
            }
        }
        section("historyCard", "Recent movements", as = card) {
            list("history", of = Movement, as = table) {
                visibleWhen("@history is not empty")
                look("Column headers: Part, Direction, Quantity.")
                text("part")
                text("direction", as = DirectionBadge)
                text("quantity")
            }
            text("noHistory", "No movements yet.", as = caption) {
                visibleWhen("@history is empty")
            }
        }
        use("toast", Toast)
    }

    on(type, search) {
        step("set @pager.page to 1")
    }

    on(choose, category) {
        step("set @pager.page to 1")
    }

    on(choose, sortBy) {
        step("set @pager.page to 1")
    }

    on(click, receive) {
        if("@quantity is not a number or is not above 0") {
            step("set @toast.message to 'Enter a whole number above 0'")
            stop  // @parts, @history and @amount stay unchanged
        }
        if("there is no part in @parts whose @name is @partChoice") {
            stop  // the select offers only the parts in @parts
        }
        step("increase the @stock of that part by @quantity")
        step("put a new @Movement with part = @partChoice, @quantity = @quantity and @direction = @In at the front of @history, then keep only the first 8 items of @history")
        step("set @toast.message to 'Received {quantity} × {partChoice}'")
        step("clear @amount")
    }

    on(click, pick) {
        if("@quantity is not a number or is not above 0") {
            step("set @toast.message to 'Enter a whole number above 0'")
            stop  // @parts, @history and @amount stay unchanged
        }
        if("there is no part in @parts whose @name is @partChoice") {
            stop  // the select offers only the parts in @parts
        }
        if("@quantity is above the @stock of that part") {
            step("set @toast.message to 'Cannot pick {quantity} × {partChoice}: only {that @stock} in stock'")
            stop  // @stock never goes below 0; @parts, @history and @amount stay unchanged
        }
        step("decrease the @stock of that part by @quantity")
        step("put a new @Movement with part = @partChoice, @quantity = @quantity and @direction = @Out at the front of @history, then keep only the first 8 items of @history")
        step("set @toast.message to 'Picked {quantity} × {partChoice}'")
        step("clear @amount")
    }

    rules {
        rule("The @stock of a part in @parts is never below 0; a pick that would take it below 0 is refused and changes neither @parts nor @history.")
        rule("@history holds at most 8 movements, newest first; only successful receive and pick actions add to @history.")
        rule("@lowCount counts every part in @parts, regardless of @search, @category or the page shown.")
    }

    always {
        see(shown, rows = atMost(6))
        see(history, rows = atMost(8))
    }

    example("start: first page sorted by name, four parts low") {
        see(lowValue, "4")
        see(totalValue, "14")
        see(shown, rows = 6)
        see(name, "Brake cable", row = 1)
        see(name, "Cassette 11-32", row = 6)
        see(pager.pageInfo, "Page 1 of 3")
        see(history, hidden)
        see(noHistory, "No movements yet.")
        see(noMatches, hidden)
        see(history, hidden)
        see(toast.message, hidden)
        snapshot("start")
    }

    example("low parts are flagged, others are not") {
        see(lowFlag, "Reorder", row = 1)
        see(lowFlag, hidden, row = 2)
        see(lowFlag, "Reorder", row = 6)
        click(pager, part = "next")
        see(name, "Chainring 44T", row = 2)
        see(lowFlag, "Reorder", row = 2)
        see(name, "Front light", row = 3)
        see(lowFlag, "Reorder", row = 3)
        see(lowFlag, hidden, row = 1)
    }

    example("receive adds stock, records it and confirms") {
        choose("Brake cable", in = partChoice)
        type("6", into = amount)
        click(receive)
        see(stock, 10, row = "Brake cable")
        see(lowFlag, hidden, row = 1)
        see(lowValue, "3")
        see(history, rows = 1)
        see(part, "Brake cable", row = 1, of = history)
        see(direction, In, row = 1)
        see(quantity, 6, row = 1)
        see(toast.message, "Received 6 × Brake cable")
        see(amount, "")
        snapshot("after receive")
    }

    example("pick removes stock and can make a part low") {
        choose("Brake fluid", in = partChoice)
        type("3", into = amount)
        click(pick)
        see(stock, 3, row = 2)
        see(lowFlag, "Reorder", row = 2)
        see(lowValue, "5")
        see(direction, Out, row = 1)
        see(toast.message, "Picked 3 × Brake fluid")
    }

    example("picking more than is in stock is refused") {
        choose("Cassette 11-32", in = partChoice)
        type("5", into = amount)
        click(pick)
        see(stock, 3, row = 6)
        see(history, hidden)
        see(toast.message, "Cannot pick 5 × Cassette 11-32: only 3 in stock")
        see(amount, "5")
        snapshot("pick refused")
    }

    example("picking exactly the stock leaves zero") {
        choose("Cassette 11-32", in = partChoice)
        type("3", into = amount)
        click(pick)
        see(stock, 0, row = 6)
        see(history, rows = 1)
        see(toast.message, "Picked 3 × Cassette 11-32")
    }

    example("a quantity that is not a positive whole number is refused") {
        type("abc", into = amount)
        click(receive)
        see(toast.message, "Enter a whole number above 0")
        see(history, hidden)
        type("0", into = amount)
        click(pick)
        see(toast.message, "Enter a whole number above 0")
        see(history, hidden)
        see(amount, "0")
        see(stock, 24, row = "Brake pads (disc)")
    }

    example("dismissing the message") {
        type("1", into = amount)
        click(receive)
        see(toast.message, "Received 1 × Brake pads (disc)")
        click(toast, part = "dismiss")
        see(toast.message, hidden)
    }

    example("search by name ignores case") {
        type("brake", into = search)
        see(shown, rows = 4)
        see(name, "Brake cable", row = 1)
        see(name, "Brake rotor 160mm", row = 4)
        see(pager.pageInfo, "Page 1 of 1")
        see(lowValue, "4")
    }

    example("search by SKU") {
        type("CBL", into = search)
        see(shown, rows = 3)
        see(name, "Brake cable", row = 1)
        see(name, "Cable housing", row = 2)
        see(name, "Shift cable", row = 3)
    }

    example("search with no match shows the empty state") {
        type("saddle", into = search)
        see(shown, hidden)
        see(pager.pageInfo, hidden)
        see(pager.next, hidden)
        see(emptyTitle, "No parts found")
        snapshot("no matches")
    }

    example("filter by category") {
        choose(OnlyDrivetrain, in = category)
        see(shown, rows = 3)
        see(name, "Cassette 11-32", row = 1)
        see(partCategory, Drivetrain, row = 1, of = shown)
        see(reorderLevel, 3, row = 1)
        see(name, "Chain 11-speed", row = 2)
        see(name, "Chainring 44T", row = 3)
        choose(AllCategories, in = category)
        see(shown, rows = 6)
    }

    example("search and filter together") {
        choose(OnlyCables, in = category)
        type("cable", into = search)
        see(shown, rows = 3)
        type("shift", into = search)
        see(shown, rows = 1)
        see(sku, "CBL-009", row = 1)
    }

    example("search ignores surrounding spaces") {
        type(" cable ", into = search)
        see(shown, rows = 3)
    }

    example("sort by stock, lowest first") {
        choose(ByStock, in = sortBy)
        see(name, "Front light", row = 1)
        see(stock, 0, row = 1)
        see(name, "Chainring 44T", row = 2)
        see(name, "Cassette 11-32", row = 3)
        see(name, "Brake cable", row = 4)
        see(name, "Brake fluid", row = 6)
        click(pager, part = "next")
        click(pager, part = "next")
        see(name, "Inner tube 700x28", row = 2)
        snapshot("sorted by stock")
    }

    example("paging, and filters return to page 1") {
        click(pager, part = "next")
        see(name, "Chain 11-speed", row = 1)
        see(pager.pageInfo, "Page 2 of 3")
        click(pager, part = "next")
        see(shown, rows = 2)
        see(name, "Tyre levers", row = 2)
        see(pager.next, disabled)
        choose(OnlyTyres, in = category)
        see(pager.pageInfo, "Page 1 of 1")
        see(shown, rows = 3)
    }

    example("history keeps the last 8 movements, newest first") {
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        type("1", into = amount)
        click(receive)
        choose("Shift cable", in = partChoice)
        type("2", into = amount)
        click(pick)
        see(history, rows = 8)
        see(part, "Shift cable", row = 1, of = history)
        see(direction, Out, row = 1)
        see(quantity, 2, row = 1)
        see(part, "Brake pads (disc)", row = 8, of = history)
        see(stock, 32, row = "Brake pads (disc)")
        snapshot("full history")
    }
}
