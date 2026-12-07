app("HeldChecks") {
    purpose("Only the agreement holds or rejects a call: `its status is held` / `rejected` need an external endpoint through std.actions.")
    language(2)

    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
        through(std.actions) {
            set(agree, permissions)
        }
    }

    uses(pay.paymentsApi, as = direct) {
        testedWith("apps/api/payments-api.intent.dsl")
    }

    state {
        has("permissions", List(Permission), listOf())
        has("message", Text, "")
    }

    screen {
        button("buy", "Buy")
        text("message")
    }

    on(click, buy) {
        step("call @pay.charge with @amount = 500 and @description = 'Tea'")
        step("call @pay.getCharge with @id = 1")
        step("call @direct.charge with @amount = 500 and @description = 'Tea'")
    }

    on(answer, of = pay.charge) {
        if("its status is held") {  // expect-not: EFFECT
            step("set @message to 'Waiting'")
        }
        elseIf("its status is rejected") {  // expect-not: EFFECT
            step("set @message to 'Rejected'")
        }
        else {
            step("set @message to 'Paid'")
        }
    }

    on(answer, of = pay.getCharge) {
        if("its status is held") {  // expect: EFFECT
            step("set @message to 'Waiting'")
        }
    }

    on(answer, of = direct.charge) {
        if("its status is rejected") {  // expect: EFFECT
            step("set @message to 'Rejected'")
        }
        elseIf("its status is unknown") {  // expect-not: EFFECT
            step("set @message to 'Unknown'")
        }
    }

    example("held") {
        click(buy)
        see(message, "Waiting")
    }
}
