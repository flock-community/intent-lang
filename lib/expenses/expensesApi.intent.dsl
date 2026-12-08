contract(expenses.expensesApi) {
    purpose("Team expenses over HTTP: employees submit, a manager who did not submit an expense decides on it. Every call carries a key (std.http.sendKey).")
    language(3)

    import(expenses.expenses)

    everyEndpoint { answers(401, Problem) }  // without a known key (std.http.apiKey)
    everyEndpoint { answers(403, Problem) }  // a caller the access rules do not permit

    event(expenseDecided, Expense, "an expense was approved or rejected")

    endpoint(me, GET, "/me", "who the caller is, and the roles they have") {
        answers(200, Me)
    }

    endpoint(submitExpense, POST, "/expenses", "submits an expense of the caller's; it waits for a decision") {
        body(description, Text)
        body(amount, Decimal)
        body(category, Category)
        answers(201, Expense)
        answers(400, Problem)
    }

    endpoint(myExpenses, GET, "/expenses/mine", "the caller's own expenses, newest first") {
        answers(200, List(Expense))
    }

    endpoint(pendingExpenses, GET, "/expenses/pending", "the expenses that wait for a decision, newest first") {
        answers(200, List(Expense))
    }

    endpoint(approveExpense, POST, "/expenses/{id}/approve", "approves an expense and announces the decision") {
        path(id, ref(Expense))
        answers(200, Expense)
        answers(404, Problem)
    }

    endpoint(rejectExpense, POST, "/expenses/{id}/reject", "rejects an expense and announces the decision") {
        path(id, ref(Expense))
        answers(200, Expense)
        answers(404, Problem)
    }
}
