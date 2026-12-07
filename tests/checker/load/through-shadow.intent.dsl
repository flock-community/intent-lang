app("ThroughShadowChecks") {
    purpose("A client layer's records are the app's: the app cannot declare its own with the same name.")
    language(2)

    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
        through(std.actions) {
            set(agree, permissions)
        }
    }

    record("Permission") {  // expect: DUPLICATE
        has("endpoint", Text)
        has("count", Text)
    }

    state {
        has("permissions", List(Permission), listOf())
    }

    screen {
        text("shown", "ok")
    }

    example("nothing") {
        see(shown, "ok")
    }
}
