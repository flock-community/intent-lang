app(LedgerApi) {
    purpose("A ledger: only deposits and withdrawals change the balance, and a recorded deposit or withdrawal is never removed and never changes.")
    purpose("Once a day a fee of 1.00 is withdrawn, while the balance allows it.")
    language(3)

    profile(api)

    contract {
        endpoint(deposit, POST, "/deposits", "puts money into the account") {
            body(amount, Decimal)
            answers(201, Deposit)
            answers(400, Problem)
        }

        endpoint(withdraw, POST, "/withdrawals", "takes money out of the account, never more than is there") {
            body(amount, Decimal)
            answers(201, Withdrawal)
            answers(400, Problem)
            answers(409, Problem)
        }

        endpoint(showBalance, GET, "/balance", "the money in the account now") {
            answers(200, Balance)
        }

        endpoint(listWithdrawals, GET, "/withdrawals", "the withdrawals, oldest first, the daily fees among them") {
            answers(200, List(Withdrawal))
        }
    }

    examplesStartAt("2026-09-24 09:00")

    refined(Amount, Decimal, min = 0.01, max = 10000)  // euros with cents

    record(Deposit) {
        has(id, Int)
        has(amount, Decimal)
    }

    record(Withdrawal) {
        has(id, Int)
        has(amount, Decimal)
        has(fee, Bool)  // the daily fee, not a request
    }

    record(Balance) {
        has(amount, Decimal)
    }

    state {
        stored(balance, Decimal, 0)
        stored(deposits, List(Deposit), listOf())
        stored(withdrawals, List(Withdrawal), listOf())
    }

    endpoint(deposit) {
        if("@amount is not a valid @Amount") {
            answer("400 'The amount must be between 0.01 and 10000.00'")
        }
        step("add a @Deposit to the end of @deposits with @id = the highest @id in @deposits + 1, or 1 when there is none and the given @amount")
        step("increase @balance by @amount")
        answer("201 with the new deposit")
    }

    endpoint(withdraw) {
        if("@amount is not a valid @Amount") {
            answer("400 'The amount must be between 0.01 and 10000.00'")
        }
        if("@amount is above @balance") {
            answer("409 'Not enough money'")
        }
        step("add a @Withdrawal to the end of @withdrawals with @id = the highest @id in @withdrawals + 1, or 1 when there is none, the given @amount and @fee = false")
        step("decrease @balance by @amount")
        answer("201 with the new withdrawal")
    }

    endpoint(showBalance) {
        answer("200 with a @Balance with @amount = @balance")
    }

    endpoint(listWithdrawals) {
        answer("200 with @withdrawals")
    }

    every(1d) {
        if("@balance is below 1") {
            stop
        }
        step("add a @Withdrawal to the end of @withdrawals with @id = the highest @id in @withdrawals + 1, or 1 when there is none, @amount = 1 and @fee = true")
        step("decrease @balance by 1")
    }

    always {
        rule("@balance is at least 0")
        rule("@balance is @balance before plus the sum of @amount over the new @deposits minus the sum of @amount over the new @withdrawals")
        rule("a @Deposit is never removed")
        rule("a @Deposit's @amount never changes")
        rule("a @Withdrawal is never removed")
        rule("a @Withdrawal's @amount never changes")
    }

    example("a deposit adds to the balance") {
        call(deposit, amount = 25.50)
        see(deposit.status, 201)
        see(deposit.body.id, 1)
        see(deposit.body.amount, 25.5)
        call(showBalance)
        see(showBalance.body.amount, 25.5)
    }

    example("a withdrawal takes from the balance") {
        call(deposit, amount = 100)
        call(withdraw, amount = 40)
        see(withdraw.status, 201)
        see(withdraw.body.id, 1)
        see(withdraw.body.fee, false)
        call(showBalance)
        see(showBalance.body.amount, 60)
    }

    example("a withdrawal above the balance is refused") {
        call(deposit, amount = 10)
        call(withdraw, amount = 10.01)
        see(withdraw.status, 409)
        see(withdraw.body.error, "Not enough money")
        call(showBalance)
        see(showBalance.body.amount, 10)
    }

    example("an amount out of range is refused") {
        call(deposit, amount = 0)
        see(deposit.status, 400)
        see(deposit.body.error, "The amount must be between 0.01 and 10000.00")
        call(deposit, amount = 10000.01)
        see(deposit.status, 400)
        call(withdraw, amount = minus(5))
        see(withdraw.status, 400)
        see(withdraw.body.error, "The amount must be between 0.01 and 10000.00")
    }

    example("the daily fee is a withdrawal") {
        call(deposit, amount = 5)
        wait(1d)
        call(showBalance)
        see(showBalance.body.amount, 4)
        call(listWithdrawals)
        see(listWithdrawals.body, rows = 1)
        see(listWithdrawals.`body[1]`.amount, 1)
        see(listWithdrawals.`body[1]`.fee, true)
    }

    example("no fee while the balance is below 1.00") {
        call(deposit, amount = 0.50)
        wait(2d)
        call(showBalance)
        see(showBalance.body.amount, 0.5)
        call(listWithdrawals)
        see(listWithdrawals.body, rows = 0)
    }

    example("the ledger survives a restart") {
        call(deposit, amount = 20)
        call(withdraw, amount = 5)
        restart
        call(showBalance)
        see(showBalance.body.amount, 15)
        call(listWithdrawals)
        see(listWithdrawals.body, rows = 1)
    }
}
