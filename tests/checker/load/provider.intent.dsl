app(ProviderChecks) {
    purpose("The module a `wire` names must check clean and implement the contract of its `uses`; what is wrong with it is said on the `wire` line.")
    language(2)

    uses(notify.alertsApi, as = alerts)  // expect-not: PROVIDER

    uses(pay.paymentsApi, as = wrong)

    uses(pay.paymentsApi, as = pay)

    examplesWith {
        wire(alerts, "tests/checker/load/contract.intent.dsl")  // expect: PROVIDER
        wire(wrong, "apps/api/alerts-api.intent.dsl")  // expect: PROVIDER
        wire(pay, "apps/api/payments-api.intent.dsl")  // expect-not: PROVIDER
    }

    state {
        has(count, Int, 0)
    }

    screen {
        text(count)
    }

    example("nothing yet") {
        see(count, 0)
    }
}
