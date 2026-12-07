app("ExpensesApi") {
    purpose("Employees submit expenses; a manager who did not submit an expense approves or rejects it, while it is pending.")
    purpose("The service keeps that promise itself: no one approves their own expense, whatever their screen does.")
    language(2)

    import(expenses.expenses)

    implements(expenses.expensesApi)

    behind("secure", std.http.secure)
    behind("auth", std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-11", "Ann")
            row("k-mo-22", "Mo")
            row("k-kim-33", "Kim")
        }
    }

    record("Grant") {
        has("who", Text)
        has("role", Role)
    }

    derive {
        let("nextId", Int, "the highest @id in @expenses + 1, or 1 when there is none")
    }

    state {
        stored("grants", List(Grant)) {
            columns(who, role)
            row("Ann", Employee)
            row("Mo", Employee)
            row("Mo", Manager)
            row("Kim", Manager)
        }
        stored("expenses", List(Expense), listOf())
    }

    access {
        roles(grants)
        rule("any caller may call @me")
        rule("an @Employee may call @submitExpense and @myExpenses")
        rule("a @Manager may call @pendingExpenses, @approveExpense and @rejectExpense")
        rule("no one may call @approveExpense and @rejectExpense when that expense's @submitter is the @caller: 'Someone else must decide on your own expense'")
        rule("no one may call @approveExpense and @rejectExpense when that expense's @status is not @Pending: 'This expense has been decided'")
        rule("an @Employee may hear @expenseDecided when its body's @submitter is the @caller")
        rule("a @Manager may hear every event")
    }

    endpoint("me") {
        answer("200 with a @Me with @name = the @caller and @roles = the @role of every grant in @grants whose @who is the @caller, in the order of @grants")
    }

    endpoint("submitExpense") {
        if("@description, trimmed, is blank") {
            answer("400 'Description is required'")
        }
        if("@amount is at most 0") {
            answer("400 'Amount must be above 0'")
        }
        step("add an @Expense to the end of @expenses with @id = @nextId, @description = @description trimmed, the given @amount and @category, @status @Pending, @submitter = the @caller and @approver = nothing")
        answer("201 with the new expense")
    }

    endpoint("myExpenses") {
        answer("200 with the @expenses whose @submitter is the @caller sorted by @id, highest first")
    }

    endpoint("pendingExpenses") {
        answer("200 with the @expenses whose @status is @Pending sorted by @id, highest first")
    }

    endpoint("approveExpense") {
        if("that expense does not exist") {
            answer("404 'No such expense'")
        }
        step("set its @status to @Approved")
        step("set its @approver to the @caller")
        step("publish @expenseDecided with the expense")
        answer("200 with the expense")
    }

    endpoint("rejectExpense") {
        if("that expense does not exist") {
            answer("404 'No such expense'")
        }
        step("set its @status to @Rejected")
        step("set its @approver to the @caller")
        step("publish @expenseDecided with the expense")
        answer("200 with the expense")
    }

    always {
        rule("every @Expense in @expenses whose @approver is not nothing has an @approver that is not its @submitter")
        rule("an @Expense whose @status was @Approved never changes")
        rule("an @Expense's @status only changes from @Pending to @Approved or @Rejected")
    }

    example("who am I") {
        call(me, as("Kim"))
        see(me.status, 200)
        see(me.body.roles, rows = 1)
        call(me, as("Mo"))
        see(me.body.name, "Mo")
        see(me.body.roles, rows = 2)
        see(me.body.roles[2], "Manager")
        call(me, as("Ann"))
        see(me.body.roles, rows = 1)
        call(me)
        see(me.status, 401)
    }

    example("a manager cannot approve their own expense, another manager can") {
        call(submitExpense, as("Mo"), description = "Hotel", amount = 120.50, category = Travel)
        see(submitExpense.status, 201)
        see(submitExpense.body.submitter, "Mo")
        see(submitExpense.body.status, "Pending")
        call(approveExpense, as("Mo"), id = 1)
        see(approveExpense.status, 403)
        see(approveExpense.body.error, "Someone else must decide on your own expense")
        call(approveExpense, as("Kim"), id = 1)
        see(approveExpense.status, 200)
        see(approveExpense.body.approver, "Kim")
        see(expenseDecided.body.status, "Approved")
    }

    example("an employee cannot approve at all") {
        call(submitExpense, as("Mo"), description = "Taxi", amount = 20, category = Travel)
        call(approveExpense, as("Ann"), id = 1)
        see(approveExpense.status, 403)
        see(approveExpense.body.error, "Not allowed")
        call(pendingExpenses, as("Ann"))
        see(pendingExpenses.status, 403)
        call(pendingExpenses, as("Kim"))
        see(pendingExpenses.body, rows = 1)
    }

    example("a decided expense stays decided") {
        call(submitExpense, as("Ann"), description = "Lunch", amount = 15, category = Meals)
        call(rejectExpense, as("Kim"), id = 1)
        see(rejectExpense.status, 200)
        see(rejectExpense.body.status, "Rejected")
        call(approveExpense, as("Mo"), id = 1)
        see(approveExpense.status, 403)
        see(approveExpense.body.error, "This expense has been decided")
        see(audit[2].caller, "Kim")
        see(audit[3].caller, "Mo")
        see(audit[3].decision, "refused")
    }

    example("each employee sees their own expenses") {
        call(submitExpense, as("Ann"), description = "Train", amount = 42.10, category = Travel)
        call(submitExpense, as("Mo"), description = "Keyboard", amount = 89, category = Equipment)
        call(myExpenses, as("Ann"))
        see(myExpenses.body, rows = 1)
        see(myExpenses.body[1].description, "Train")
        call(myExpenses, as("Kim"))
        see(myExpenses.status, 403)
    }

    example("what an expense needs") {
        call(submitExpense, as("Ann"), description = "  ", amount = 10, category = Other)
        see(submitExpense.status, 400)
        see(submitExpense.body.error, "Description is required")
        call(submitExpense, as("Ann"), description = "Pens", amount = 0, category = Other)
        see(submitExpense.status, 400)
        see(submitExpense.body.error, "Amount must be above 0")
    }

    example("no such expense") {
        call(approveExpense, as("Kim"), id = 9)
        see(approveExpense.status, 404)
        call(rejectExpense, as("Kim"), id = 9)
        see(rejectExpense.status, 404)
    }
}
