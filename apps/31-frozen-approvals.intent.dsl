app("FrozenApprovals") {
    purpose("An approver approves or rejects expenses. A decided expense never changes and is never removed: only a pending one can be edited.")
    language(2)

    choice("Status", Pending, Approved, Rejected)

    record("Expense") {
        has("id", Int)
        has("description", Text)
        has("amount", Decimal)  // euros with cents
        has("status", Status)
    }

    state {
        has("expenses", List(Expense)) {
            columns(id, description, amount, status)
            row(1, "Train to Utrecht", 120.50, Pending)
            row(2, "Team lunch", 45.00, Approved)
            row(3, "Standing desk", 899.99, Rejected)
        }
        has("descriptionDraft", Text, "")
        has("amountDraft", Text, "")
        has("editing", Maybe(Int), nothing)  // the id of the expense whose amount is being edited
        has("editDraft", Text, "")
    }

    derive {
        let("amountValue", Decimal, "@amountDraft read as a decimal")
        let("editValue", Decimal, "@editDraft read as a decimal")
    }

    screen {
        heading("Expenses")

        section("submitForm", "New expense") {
            field("descriptionDraft", "Description")
            field("amountDraft", "Amount (EUR)")
            button("submit", "Submit")
        }

        list("expenses", of = Expense) {
            text("description")
            text("amountShown", "€ {amount as money}")
            text("status")
            button("approve", "Approve") {
                enabledWhen("its @status is @Pending")
            }
            button("reject", "Reject") {
                enabledWhen("its @status is @Pending")
            }
            button("edit", "Edit") {
                enabledWhen("its @status is @Pending")
            }
        }

        section("editForm", "Edit the amount") {
            visibleWhen("there is an @editing")
            field("editDraft", "New amount (EUR)")
            button("save", "Save")
            button("cancel", "Cancel")
        }
    }

    on(click, submit) {
        if("@descriptionDraft is blank") {
            stop
        }
        if("@amountDraft does not read as a decimal above 0") {
            stop
        }
        step("add an @Expense to the end of @expenses with @id = the highest @id in @expenses + 1, or 1 when there is none, @description = @descriptionDraft trimmed, @amount = @amountValue, @status @Pending")
        step("clear @descriptionDraft and @amountDraft")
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

    on(click, edit) {
        if("that expense's @status is not @Pending") {
            stop
        }
        step("set @editing to that expense's @id")
        step("set @editDraft to ''")
    }

    on(click, save) {
        if("there is no @editing") {
            stop
        }
        if("@editDraft does not read as a decimal above 0") {
            stop
        }
        // The expense may have been decided since Edit was clicked: then the edit is dropped.
        if("there is no expense whose @id is @editing and whose @status is @Pending") {
            step("clear @editing and @editDraft")
            stop
        }
        step("set the @amount of that expense to @editValue")
        step("clear @editing and @editDraft")
    }

    on(click, cancel) {
        step("clear @editing and @editDraft")
    }

    always {
        rule("no two @expenses have the same @id")
        rule("an @Expense whose @status was @Approved never changes")
        rule("an @Expense whose @status was @Rejected never changes")
        rule("an @Expense's @status only changes from @Pending to @Approved or @Rejected")
        rule("every @status in the new @expenses is @Pending")
        rule("an @Expense is never removed")
    }

    example("the expenses, and what can be done to each") {
        see(expenses, rows = 3)
        see(description, "Train to Utrecht", row = 1)
        see(amountShown, "€ 120.50", row = 1)
        see(status, "Pending", row = 1)
        see(status, "Approved", row = 2)
        see(status, "Rejected", row = 3)
        see(approve, enabled, row = 1)
        see(edit, enabled, row = 1)
        see(approve, disabled, row = 2)
        see(reject, disabled, row = 2)
        see(edit, disabled, row = 2)
        see(edit, disabled, row = 3)
        see(editForm, hidden)
    }

    example("a pending expense is approved") {
        click(approve, row = 1)
        see(status, "Approved", row = 1)
        see(approve, disabled, row = 1)
        see(edit, disabled, row = 1)
    }

    example("a pending expense is rejected") {
        click(reject, row = 1)
        see(status, "Rejected", row = 1)
        see(reject, disabled, row = 1)
        see(edit, disabled, row = 1)
    }

    example("a new expense is pending") {
        type("  Taxi  ", into = descriptionDraft)
        type("38,50", into = amountDraft)
        click(submit)
        see(expenses, rows = 4)
        see(description, "Taxi", row = 4)
        see(amountShown, "€ 38.50", row = 4)
        see(status, "Pending", row = 4)
        see(descriptionDraft, "")
        see(amountDraft, "")
    }

    example("an expense without a description or amount is refused") {
        type("12", into = amountDraft)
        click(submit)
        type("Lunch", into = descriptionDraft)
        type("0", into = amountDraft)
        click(submit)
        see(expenses, rows = 3)
    }

    example("a new expense can be approved") {
        type("Taxi", into = descriptionDraft)
        type("20", into = amountDraft)
        click(submit)
        click(approve, row = 4)
        see(status, "Approved", row = 4)
    }

    example("a pending expense's amount is edited") {
        click(edit, row = 1)
        see(editForm, shown)
        type("99.90", into = editDraft)
        click(save)
        see(amountShown, "€ 99.90", row = 1)
        see(status, "Pending", row = 1)
        see(editForm, hidden)
    }

    example("an edit is cancelled") {
        click(edit, row = 1)
        type("5", into = editDraft)
        click(cancel)
        see(editForm, hidden)
        see(amountShown, "€ 120.50", row = 1)
    }

    example("an edit of an expense approved in the meantime is dropped") {
        click(edit, row = 1)
        type("99", into = editDraft)
        click(approve, row = 1)
        click(save)
        see(amountShown, "€ 120.50", row = 1)
        see(status, "Approved", row = 1)
        see(editForm, hidden)
    }

    example("an amount that is not a positive number is not saved") {
        click(edit, row = 1)
        type("zero", into = editDraft)
        click(save)
        see(editForm, shown)
        see(amountShown, "€ 120.50", row = 1)
    }
}
