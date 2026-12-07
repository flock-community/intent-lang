bundle("expenses.expenses") {
    purpose("Team expenses: what an employee spent, and who decided on it.")
    language(2)

    choice("Category", Travel, Meals, Equipment, Other)
    choice("ExpenseStatus", Pending, Approved, Rejected)
    choice("Role", Employee, Manager)

    record("Expense") {
        has("id", Int)
        has("description", Text)
        has("amount", Decimal)
        has("category", Category)
        has("status", ExpenseStatus)
        has("submitter", Text)  // who submitted it (the caller, as the key layer names them)
        has("approver", Maybe(Text))  // who decided on it; nothing while it is pending
    }

    record("Me") {
        has("name", Text)  // the caller
        has("roles", List(Role))  // the roles the caller holds now
    }
}
