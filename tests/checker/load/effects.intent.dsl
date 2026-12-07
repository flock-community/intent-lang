app("EffectOrder") {
    language(2)

    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
    }

    state {
        has("last", Maybe(Charge), nothing)
    }

    screen {
        button("buy", "Buy")
        button("buyLate", "Buy, receipt first")
    }

    on(click, buy) {
        step("call @pay.charge with @amount = 1250 and @description = 'Yoga'")
        step("call @pay.sendReceipt with @id = 1 and @email = 'ann@example.com'")
    }

    on(click, buyLate) {
        step("call @pay.sendReceipt with @id = 1 and @email = 'ann@example.com'")
        step("call @pay.charge with @amount = 1250 and @description = 'Yoga'")  // expect: PIVOT
    }

    on(answer, of = pay.charge) {
        step("set @last to its body")
    }

    on(answer, of = pay.sendReceipt) {
        stop
    }
}
