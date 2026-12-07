app("PivotOrder") {
    purpose("A call that cannot be undone goes last: a receipt (an email) cannot be unsent, a charge can be refunded.")
    language(2)

    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
    }

    state {
        has("last", Maybe(Charge), nothing)
    }

    screen {
        button("receiptFirst", "Receipt first")
        button("chargeFirst", "Charge first")
    }

    on(click, receiptFirst) {
        step("call @pay.sendReceipt with @id = 1 and @email = 'ann@example.com'")
        step("call @pay.charge with @amount = 500 and @description = 'Tea'")  // expect: PIVOT
    }

    on(click, chargeFirst) {
        step("call @pay.charge with @amount = 500 and @description = 'Tea'")  // expect-not: PIVOT
        step("call @pay.sendReceipt with @id = 1 and @email = 'ann@example.com'")  // expect-not: PIVOT
        step("undo @pay.sendReceipt")  // expect: EFFECT
    }

    on(answer, of = pay.charge) {
        step("set @last to its body")
    }

    on(answer, of = pay.sendReceipt) {
        stop
    }
}
