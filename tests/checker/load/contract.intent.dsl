app("ContractChecks") {
    purpose("An implementation matches its contract exactly: every endpoint, no extra ones, the contract's signatures and events.")
    language(2)

    import(notify.alerts)

    implements(notify.alertsApi)  // expect-not: CONTRACT

    state {
        has("alerts", List(Alert), listOf())
    }

    event("alertCleared", Alert)  // expect: CONTRACT

    endpoint("raise", POST, "/alerts/new") {  // expect: CONTRACT
        body("text", Text)
        body("level", Level)
        answer("201 with an @Alert with @id = 1, the given @text and the given @level")
    }

    endpoint("listAlerts") {  // expect: CONTRACT
        query("level", Maybe(Level))
        answer("200 with @alerts")
    }

    endpoint("clear", POST, "/alerts/clear") {  // expect: CONTRACT
        answer("204")
    }

    example("raise") {
        call(raise, text = "x", level = Info)
        see(raise.status, 201)
    }
}
