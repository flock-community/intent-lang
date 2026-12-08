// A module has one contract: its own block, or the contract it implements (tests/dsl.test.ts).
app(Alerts) {
    purpose("Two contracts for one service.")
    language(3)
    profile(api)
    import(notify.alerts)
    implements(notify.alertsApi)

    contract {  // expect: DUPLICATE
        endpoint(countAlerts, GET, "/alerts/count", "how many alerts there are") {
            answers(200, Int)
        }
    }

    state {
        has(alerts, List(Alert), listOf())
    }

    endpoint(raise) {
        step("add an @Alert to the end of @alerts with @id = the number of @alerts + 1, the given @text and the given @level")
        step("publish @alertRaised with the new alert")
        answer("201 with the new alert")
    }

    endpoint(listAlerts) {
        if("@level is nothing") {
            answer("200 with @alerts")
        }
        answer("200 with the @alerts whose @level is the given @level")
    }

    endpoint(countAlerts) {  // expect: CONTRACT
        answer("200 with the number of @alerts")
    }
}
