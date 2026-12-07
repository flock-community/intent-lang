app("ExpenseApprovals") {
    purpose("Team expense approvals: an employee submits an expense, a manager approves or rejects it while it is pending.")
    purpose("The screen shows the pending expenses, newest first, and per category the total of the approved ones.")
    language(2)

    import(std.feedback)
    import(ui.admin)

    choice("Category", Travel, Meals, Equipment, Other)
    choice("Status", Pending, Approved, Rejected)

    refined("Amount", Decimal, min = 0.01, max = 5000)  // more than zero (in whole cents) and at most 5000.00 euros
    refined("AmountText", Text, matching = "\s*\d{1,4}([.,]\d{1,2})?\s*")  // euros, optionally with one or two digits of cents

    record("Expense") {
        has("id", Int)
        has("description", Text)
        has("amount", Decimal)  // euros with cents
        has("category", Category)
        has("status", Status)
    }

    state {
        stored("expenses", List(Expense)) {
            columns(id, description, amount, category, status)
            row(1, "Train to Utrecht", 120.50, Travel, Pending)
            row(2, "Team lunch", 45.00, Meals, Approved)
            row(3, "Hotel Berlin", 310.20, Travel, Approved)
            row(4, "Standing desk", 899.99, Equipment, Rejected)
            row(5, "Printer paper", 12.00, Other, Pending)
            row(6, "Conference flights", 5000.00, Travel, Approved)
        }
        has("descriptionDraft", Text, "")
        has("amountDraft", Text, "")
        has("categoryDraft", Category, Travel)
    }

    derive {
        let("pending", "the @expenses whose @status is @Pending sorted by @id, highest first")
        let("amountValue", Decimal, "@amountDraft read as a decimal")
        let("travelTotal", Decimal, "the sum of @amount over the @expenses whose @category is @Travel and whose @status is @Approved")
        let("mealsTotal", Decimal, "the sum of @amount over the @expenses whose @category is @Meals and whose @status is @Approved")
        let("equipmentTotal", Decimal, "the sum of @amount over the @expenses whose @category is @Equipment and whose @status is @Approved")
        let("otherTotal", Decimal, "the sum of @amount over the @expenses whose @category is @Other and whose @status is @Approved")
    }

    screen {
        heading("Expense approvals", as = title)

        section("submitForm", "Submit an expense", as = card) {
            field("descriptionDraft", "Description")
            field("amountDraft", "Amount (EUR)")
            select("categoryDraft", "Category")
            button("submit", "Submit", as = primary)
        }

        section("pendingCard", "Pending", as = card) {
            list("pending", of = Expense, as = table) {
                text("description")
                text("category")
                text("amountShown", "€ {amount as money}")
                button("approve", "Approve", as = primary)
                button("reject", "Reject", as = danger)
            }
            section("nonePending", as = EmptyState) {
                visibleWhen("@pending is empty")
                text("nonePendingTitle", "Nothing to approve")
            }
        }

        section("totals", as = grid) {
            section("travelCard", as = StatCard) {
                text("travelLabel", "Travel")
                text("travelShown", "€ {travelTotal as money}")
            }
            section("mealsCard", as = StatCard) {
                text("mealsLabel", "Meals")
                text("mealsShown", "€ {mealsTotal as money}")
            }
            section("equipmentCard", as = StatCard) {
                text("equipmentLabel", "Equipment")
                text("equipmentShown", "€ {equipmentTotal as money}")
            }
            section("otherCard", as = StatCard) {
                text("otherLabel", "Other")
                text("otherShown", "€ {otherTotal as money}")
            }
        }

        use("toast", Toast)
    }

    on(click, submit) {
        if("@descriptionDraft is blank") {
            step("set @toast.message to 'Please enter a description.'")
            stop
        }
        if("@amountDraft is not a valid @AmountText") {
            step("set @toast.message to 'The amount must be more than 0.00 and at most 5000.00 euros.'")
            stop
        }
        if("@amountValue is not a valid @Amount") {
            step("set @toast.message to 'The amount must be more than 0.00 and at most 5000.00 euros.'")
            stop
        }
        step("add an @Expense to the end of @expenses with @id = the highest @id in @expenses + 1, or 1 when there is none, @description = @descriptionDraft trimmed, @amount = @amountValue, @category = @categoryDraft, @status @Pending")
        step("clear @descriptionDraft and @amountDraft")
        step("set @toast.message to ''")
    }

    on(click, approve) {
        if("that expense's @status is not @Pending") {
            stop
        }
        step("set the @status of that expense to @Approved")
    }

    on(click, reject) {
        if("that expense's @status is not @Pending") {
            stop
        }
        step("set the @status of that expense to @Rejected")
    }

    rules {
        rule("The @categoryDraft stays as chosen after a submission, so several of one category can be entered in a row.")
    }

    always {
        see(amountShown, above(0), every = pending)
        see(amountShown, atMost(5000), every = pending)
        see(travelShown, atLeast(0))
        see(mealsShown, atLeast(0))
        see(equipmentShown, atLeast(0))
        see(otherShown, atLeast(0))
        rule("every @amount in @expenses is a valid @Amount")
        rule("no @Expense in @expenses has a blank @description")
        rule("no two @expenses have the same @id")
        rule("an @Expense whose @status was @Approved never changes")
        rule("an @Expense whose @status was @Rejected never changes")
        rule("an @Expense's @status only changes from @Pending to @Approved or @Rejected")
        rule("every @status in the new @expenses is @Pending")
        rule("an @Expense is never removed")
    }

    example("the pending expenses, newest first, and the approved totals") {
        see(pending, rows = 2)
        see(description, "Printer paper", row = 1)
        see(category, "Other", row = 1)
        see(amountShown, "€ 12.00", row = 1)
        see(description, "Train to Utrecht", row = 2)
        see(amountShown, "€ 120.50", row = 2)
        see(travelShown, "€ 5310.20")
        see(mealsShown, "€ 45.00")
        see(equipmentShown, "€ 0.00")
        see(otherShown, "€ 0.00")
        see(nonePending, hidden)
        see(toast.message, hidden)
        snapshot("main page")
    }

    example("a new expense is pending and shown first") {
        type("Taxi to airport", into = descriptionDraft)
        type("38,50", into = amountDraft)
        choose(Meals, in = categoryDraft)
        click(submit)
        see(pending, rows = 3)
        see(description, "Taxi to airport", row = 1)
        see(category, "Meals", row = 1)
        see(amountShown, "€ 38.50", row = 1)
        see(descriptionDraft, "")
        see(amountDraft, "")
        see(categoryDraft, Meals)
        see(mealsShown, "€ 45.00")
        see(toast.message, hidden)
    }

    example("the description is trimmed") {
        type("  Parking  ", into = descriptionDraft)
        type("7.5", into = amountDraft)
        click(submit)
        see(description, "Parking", row = 1)
        see(category, "Travel", row = 1)
        see(amountShown, "€ 7.50", row = 1)
    }

    example("an empty description is refused") {
        type("25.00", into = amountDraft)
        click(submit)
        see(toast.message, "Please enter a description.")
        see(pending, rows = 2)
        see(amountDraft, "25.00")
    }

    example("a description of only spaces is refused") {
        type("   ", into = descriptionDraft)
        type("25.00", into = amountDraft)
        click(submit)
        see(toast.message, "Please enter a description.")
        see(pending, rows = 2)
    }

    example("an amount of zero is refused") {
        type("Coffee", into = descriptionDraft)
        type("0.00", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        see(pending, rows = 2)
        see(descriptionDraft, "Coffee")
    }

    example("an amount above 5000.00 is refused") {
        type("Laptop", into = descriptionDraft)
        type("5000.01", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        see(pending, rows = 2)
    }

    example("an amount that is not euros and cents is refused") {
        type("Lunch", into = descriptionDraft)
        type("12.345", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        type("twelve", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        type("", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        type("-5", into = amountDraft)
        click(submit)
        see(toast.message, "The amount must be more than 0.00 and at most 5000.00 euros.")
        see(pending, rows = 2)
    }

    example("the edges of the amount are accepted") {
        type("Stamp", into = descriptionDraft)
        type("0.01", into = amountDraft)
        choose(Other, in = categoryDraft)
        click(submit)
        see(amountShown, "€ 0.01", row = 1)
        type("New laptop", into = descriptionDraft)
        type("5000", into = amountDraft)
        choose(Equipment, in = categoryDraft)
        click(submit)
        see(amountShown, "€ 5000.00", row = 1)
        see(pending, rows = 4)
    }

    example("a refusal message goes away after a good submission") {
        click(submit)
        see(toast.message, "Please enter a description.")
        type("Bus ticket", into = descriptionDraft)
        type("3.20", into = amountDraft)
        click(submit)
        see(toast.message, hidden)
        see(description, "Bus ticket", row = 1)
    }

    example("approving adds to its category's total") {
        click(approve, row = "Train to Utrecht")
        see(pending, rows = 1)
        see(description, "Printer paper", row = 1)
        see(travelShown, "€ 5430.70")
        see(otherShown, "€ 0.00")
    }

    example("rejecting leaves the totals as they are") {
        click(reject, row = "Printer paper")
        see(pending, rows = 1)
        see(description, "Train to Utrecht", row = 1)
        see(otherShown, "€ 0.00")
        see(travelShown, "€ 5310.20")
    }

    example("a submitted expense can be approved") {
        type("Taxi to airport", into = descriptionDraft)
        type("38.50", into = amountDraft)
        choose(Meals, in = categoryDraft)
        click(submit)
        click(approve, row = "Taxi to airport")
        see(mealsShown, "€ 83.50")
        see(pending, rows = 2)
    }

    example("nothing left to approve") {
        click(approve, row = 1)
        click(reject, row = 1)
        see(pending, rows = 0)
        see(nonePending, shown)
        see(nonePendingTitle, "Nothing to approve")
        see(travelShown, "€ 5310.20")
        see(otherShown, "€ 12.00")
        snapshot("nothing pending")
    }

    example("expenses survive a restart, drafts do not") {
        type("Taxi", into = descriptionDraft)
        type("20", into = amountDraft)
        click(submit)
        click(approve, row = "Train to Utrecht")
        type("Half-typed", into = descriptionDraft)
        restart
        see(pending, rows = 2)
        see(description, "Taxi", row = 1)
        see(travelShown, "€ 5430.70")
        see(descriptionDraft, "")
    }
}
