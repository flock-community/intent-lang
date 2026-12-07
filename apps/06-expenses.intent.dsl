app("Expenses") {
    purpose("Share costs within a group and see who should pay whom.")
    language(2)
    record("Person") {
        has("name", Text)
    }

    record("Expense") {
        has("what", Text)
        has("payer", Text)
        has("amount", Decimal)
    }

    record("Balance") {
        has("name", Text)
        has("cents", Int)
    }

    record("Transfer") {
        has("line", Text)
    }

    state {
        has("people", List(Person), listOf())
        has("newName", Text, "")
        has("what", Text, "")
        has("amount", Text, "")
        has("payer", Maybe(Text), nothing)
        has("expenses", List(Expense), listOf())
    }

    derive {
        let("shares", "every expense is split over all @people currently in @people, in whole @cents: each person gets the @amount in @cents divided by the number of @people, rounded down; the remaining @cents go one each to the first @people in the order of @people")
        let("balances", "one @Balance per person, in the order of @people: the @cents they paid minus the sum of their @shares")
        let("transfers", "settle up, starting from @balances: while someone has a negative balance, take the person with the lowest balance (the debtor) and the person with the highest balance (the creditor), on a tie the one earlier in @people; the debtor pays the creditor the smaller of the two amounts, and both @balances change by that @amount; one @Transfer per payment, in that order, with @line '<debtor> pays <creditor> <amount as money>'")
    }

    screen {
        section("group", "People") {
            field("newName", "Name")
            button("addPerson", "Add") {
                enabledWhen("@newName is not blank and no person has that @name (trimmed, ignoring case)")
            }
            list("people", of = Person) {
                text("name")
                button("removePerson", "Remove") {
                    enabledWhen("that person paid no expense")
                }
            }
        }
        section("spending", "Add an expense") {
            visibleWhen("there are at least 2 @people")
            field("what", "What")
            field("amount", "Amount")
            select("payer", "Paid by", from = people.name)
            button("addExpense", "Add expense") {
                enabledWhen("@what is not blank, @amount reads as a decimal above 0, and there is a @payer")
            }
        }
        list("expenses", of = Expense) {
            text("expenseWhat", is = "@what")
            text("paidBy", "{payer} paid {@amount as money}")
            button("removeExpense", "Remove")
        }
        text("total", "Total {sum of all expense amounts as money}")
        list("balances", of = Balance) {
            text("balanceName", is = "@name")
            text("balance", is = "@cents as money, with '+' in front when above 0: '+16.66', '-3.34', '0.00'")
        }
        list("transfers", of = Transfer) {
            text("line")
        }
        text("settled", "All settled") {
            visibleWhen("there are no @transfers")
        }
    }

    on(click, addPerson) {
        step("add a @Person with @name = @newName trimmed to the end of @people")
        step("clear @newName")
    }

    on(click, removePerson) {
        step("remove that person from @people")
        if("@payer is that person's @name") {
            step("set @payer to nothing")
        }
    }

    on(click, addExpense) {
        if("there is no @payer") {
            stop
        }
        step("add an @Expense to the end of @expenses with @what = @what trimmed, @payer = @payer, and @amount = @amount read as a decimal, rounded to @cents")
        step("clear @what and @amount; @payer stays as it is")
    }

    on(click, removeExpense) {
        step("remove that expense from @expenses")
    }

    example("adding people") {
        see(what, hidden)
        type("Ann", into = newName)
        click(addPerson)
        see(people, rows = 1)
        see(name, "Ann", row = 1, of = people)
        see(newName, "")
        see(what, hidden)
        type(" Bob ", into = newName)
        click(addPerson)
        see(name, "Bob", row = 2, of = people)
        see(what, shown)
        type("ann", into = newName)
        see(addPerson, disabled)
        see(settled, "All settled")
    }

    example("sharing equally") {
        type("Ann", into = newName)
        click(addPerson)
        type("Bob", into = newName)
        click(addPerson)
        type("Cy", into = newName)
        click(addPerson)
        type("Dinner", into = what)
        type("30", into = amount)
        choose("Ann", in = payer)
        click(addExpense)
        see(expenses, rows = 1)
        see(expenseWhat, "Dinner", row = 1, of = expenses)
        see(paidBy, "Ann paid 30.00", row = 1)
        see(balanceName, "Cy", row = 3, of = balances)
        see(total, "Total 30.00")
        see(balance, "+20.00", row = 1)
        see(balance, "-10.00", row = 2)
        see(balance, "-10.00", row = 3)
        see(transfers, rows = 2)
        see(line, "Bob pays Ann 10.00", row = 1)
        see(line, "Cy pays Ann 10.00", row = 2)
        see(settled, hidden)
        see(what, "")
        see(amount, "")
        see(payer, "Ann")
    }

    example("remainder cents and settling up") {
        type("Ann", into = newName)
        click(addPerson)
        type("Bob", into = newName)
        click(addPerson)
        type("Cy", into = newName)
        click(addPerson)
        type("Taxi", into = what)
        type("10", into = amount)
        choose("Bob", in = payer)
        click(addExpense)
        see(balance, "-3.34", row = 1)
        see(balance, "+6.67", row = 2)
        see(balance, "-3.33", row = 3)
        see(line, "Ann pays Bob 3.34", row = 1)
        see(line, "Cy pays Bob 3.33", row = 2)
        type("Dinner", into = what)
        type("30,00", into = amount)
        choose("Ann", in = payer)
        click(addExpense)
        see(total, "Total 40.00")
        see(balance, "+16.66", row = 1)
        see(balance, "-3.33", row = 2)
        see(balance, "-13.33", row = 3)
        see(line, "Cy pays Ann 13.33", row = 1)
        see(line, "Bob pays Ann 3.33", row = 2)
    }

    example("payers cannot be removed") {
        type("Ann", into = newName)
        click(addPerson)
        type("Bob", into = newName)
        click(addPerson)
        type("Tea", into = what)
        type("5", into = amount)
        choose("Ann", in = payer)
        click(addExpense)
        see(removePerson, disabled, row = 1)
        see(removePerson, enabled, row = 2)
        click(removeExpense, row = 1)
        see(removePerson, enabled, row = 1)
        see(settled, shown)
    }

    example("checking the expense form") {
        type("Ann", into = newName)
        click(addPerson)
        type("Bob", into = newName)
        click(addPerson)
        type("Cy", into = newName)
        click(addPerson)
        type("Taxi", into = what)
        type("12,5", into = amount)
        see(addExpense, disabled)
        choose("Cy", in = payer)
        see(addExpense, enabled)
        type("abc", into = amount)
        see(addExpense, disabled)
        type("0", into = amount)
        see(addExpense, disabled)
        type("12.345", into = amount)
        click(addExpense)
        see(paidBy, "Cy paid 12.35", row = 1)
        choose("Bob", in = payer)
        click(removePerson, row = 2)
        see(payer, "")
        see(people, rows = 2)
    }
}
