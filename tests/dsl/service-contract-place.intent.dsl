// A service's contract is what its reader meets first (tests/dsl.test.ts).
app(Alerts) {
    purpose("Where a service's contract stands.")
    language(3)
    profile(api)
    import(notify.alerts)

    state {
        has(alerts, List(Alert), listOf())
    }

    contract {  // expect: SYNTAX
        endpoint(listAlerts, GET, "/alerts", "the alerts") {
            answers(200, List(Alert))
        }
    }

    endpoint(listAlerts) {
        answer("200 with @alerts")
    }

    example("no alerts yet") {
        call(listAlerts)
        see(listAlerts.status, 200)
    }
}
