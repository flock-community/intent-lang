app("ExpensesUi") {
    purpose("Team expenses after signing in with an API key: submit an expense, follow your own, and, as a manager, decide on the pending ones.")
    purpose("Who may decide is the expense service's to say: this screen shows what the service answers. It leaves out the pending list for someone who is not a manager, as a convenience: the service is what protects.")
    language(2)

    import(expenses.expenses)

    uses(expenses.expensesApi, as = exp) {
        testedWith("apps/api/expenses-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, apiKey)
        }
    }

    state {
        has("apiKey", Text, "")  // the key the user signed in with
        has("name", Text, "")  // who the service says is signed in
        has("employee", Bool, false)
        has("manager", Bool, false)
        has("mine", List(Expense), listOf())
        has("pending", List(Expense), listOf())
        has("decisions", List(Expense), listOf())  // the decisions this user heard about since signing in, oldest first
        has("newDescription", Text, "")
        has("newAmount", Text, "")
        has("newCategory", Category, Travel)
        has("problem", Text, "")
    }

    screen {
        field("apiKey", "API key")
        button("signIn", "Sign in") {
            enabledWhen("@apiKey is not blank")
        }
        text("problem") {
            visibleWhen("@problem is not empty")
        }
        section("signedIn") {
            visibleWhen("@name is not empty")
            text("greeting", "Signed in as {name}")
            section("form") {
                visibleWhen("@employee")
                field("newDescription", "Description")
                field("newAmount", "Amount")
                select("newCategory")
                button("submit", "Submit") {
                    enabledWhen("@newDescription is not blank")
                }
            }
            list("mine", of = Expense) {
                visibleWhen("@employee")
                text("description")
                text("status")
            }
            list("pending", of = Expense) {
                visibleWhen("@manager")
                text("pendingDescription", is = "@description")
                text("submitter")
                button("approve", "Approve")
                button("reject", "Reject")
            }
            list("decisions", of = Expense) {
                text("decidedDescription", is = "@description")
                text("decidedStatus", is = "@status")
            }
        }
    }

    on(click, signIn) {
        step("clear @name, @problem, @mine, @pending and @decisions")
        step("set @employee to false")
        step("set @manager to false")
        step("call @exp.me")
    }

    on(answer, of = exp.me) {
        if("its status is 200") {
            step("set @name to its body's @name")
            if("its body's @roles contains @Employee") {
                step("set @employee to true")
                step("call @exp.myExpenses")
            }
            if("its body's @roles contains @Manager") {
                step("set @manager to true")
                step("call @exp.pendingExpenses")
            }
        }
        else {
            step("set @problem to the error")
        }
    }

    on(answer, of = exp.myExpenses) {
        if("its status is 200") {
            step("set @mine to its body")
        }
    }

    on(answer, of = exp.pendingExpenses) {
        if("its status is 200") {
            step("set @pending to its body")
        }
    }

    on(click, submit) {
        if("@newAmount does not read as a decimal above 0") {
            step("set @problem to 'The amount is a number above 0'")
            stop
        }
        step("call @exp.submitExpense with @description = @newDescription, @amount = @newAmount read as a decimal and @category = @newCategory")
    }

    on(answer, of = exp.submitExpense) {
        if("its status is 201") {
            step("clear @newDescription, @newAmount and @problem")
            step("call @exp.myExpenses")
            if("@manager") {
                step("call @exp.pendingExpenses")
            }
        }
        else {
            step("set @problem to the error")
        }
    }

    on(click, approve) {
        step("call @exp.approveExpense with @id = the @id of that expense")
    }

    on(click, reject) {
        step("call @exp.rejectExpense with @id = the @id of that expense")
    }

    on(answer, of = exp.approveExpense) {
        if("its status is 200") {
            step("clear @problem")
        }
        else {
            step("set @problem to the error")
        }
        step("call @exp.pendingExpenses")
    }

    on(answer, of = exp.rejectExpense) {
        if("its status is 200") {
            step("clear @problem")
        }
        else {
            step("set @problem to the error")
        }
        step("call @exp.pendingExpenses")
    }

    on(event, of = exp.expenseDecided) {
        step("add its body to the end of @decisions")
        if("@employee") {
            step("call @exp.myExpenses")
        }
        if("@manager") {
            step("call @exp.pendingExpenses")
        }
    }

    example("Mo cannot decide on his own expense: the service refuses, and the screen says why") {
        type("k-mo-22", into = apiKey)
        click(signIn)
        see(greeting, "Signed in as Mo")
        see(submit, disabled)
        type("Hotel", into = newDescription)
        type("120.50", into = newAmount)
        click(submit)
        see(mine, rows = 1)
        see(description, "Hotel", row = 1, of = mine)
        see(status, "Pending", row = 1, of = mine)
        see(pending, rows = 1)
        see(pendingDescription, "Hotel", row = 1, of = pending)
        click(approve, row = 1)
        see(problem, "Someone else must decide on your own expense")
        see(status, "Pending", row = 1, of = mine)
        see(decisions, rows = 0)
    }

    example("another manager decides, and Mo's screen follows") {
        type("k-mo-22", into = apiKey)
        click(signIn)
        type("Taxi", into = newDescription)
        type("20", into = newAmount)
        click(submit)
        call(exp.approveExpense, as("Kim"), id = 1)
        see(status, "Approved", row = 1, of = mine)
        see(pending, rows = 0)
        see(decisions, rows = 1)
        see(decidedStatus, "Approved", row = 1, of = decisions)
    }

    example("an employee hears only about their own expenses") {
        type("k-ann-11", into = apiKey)
        click(signIn)
        see(pending, hidden)
        call(exp.submitExpense, as("Mo"), description = "Keyboard", amount = 89, category = Equipment)
        call(exp.approveExpense, as("Kim"), id = 1)
        see(decisions, rows = 0)
        see(mine, rows = 0)
        type("Train", into = newDescription)
        type("42.10", into = newAmount)
        click(submit)
        call(exp.rejectExpense, as("Kim"), id = 2)
        see(decisions, rows = 1)
        see(decidedDescription, "Train", row = 1, of = decisions)
        see(status, "Rejected", row = 1, of = mine)
    }

    example("a manager decides on someone else's expense") {
        call(exp.submitExpense, as("Ann"), description = "Lunch", amount = 15, category = Meals)
        type("k-kim-33", into = apiKey)
        click(signIn)
        see(mine, hidden)
        see(newDescription, hidden)
        see(pending, rows = 1)
        see(submitter, "Ann", row = 1)
        click(reject, row = 1)
        see(pending, rows = 0)
        see(problem, hidden)
        see(decisions, rows = 1)
    }

    example("an amount must be a number") {
        type("k-ann-11", into = apiKey)
        click(signIn)
        type("Pens", into = newDescription)
        type("a few", into = newAmount)
        click(submit)
        see(problem, "The amount is a number above 0")
        see(mine, rows = 0)
    }

    example("a wrong key") {
        see(signIn, disabled)
        type("k-bob-00", into = apiKey)
        click(signIn)
        see(problem, "Unknown API key")
        see(signedIn, hidden)
    }
}
