app("ProviderChecks") {
    purpose("The provider an api's examples run against must check clean and implement that contract.")
    language(2)

    uses(notify.alertsApi, as = alerts) {  // expect: PROVIDER
        testedWith("tests/checker/load/contract.intent.dsl")
    }

    uses(pay.paymentsApi, as = wrong) {  // expect: PROVIDER
        testedWith("apps/api/alerts-api.intent.dsl")
    }

    uses(pay.paymentsApi, as = pay) {  // expect-not: PROVIDER
        testedWith("apps/api/payments-api.intent.dsl")
    }

    state {
        has("count", Int, 0)
    }

    screen {
        text("count")
    }

    example("nothing yet") {
        see(count, 0)
    }
}
