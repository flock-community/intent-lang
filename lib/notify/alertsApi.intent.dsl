contract(notify.alertsApi) {
    purpose("Raising alerts and listing them, over HTTP. The levels travel as the service already names them: info and urgent.")
    language(3)

    import(notify.alerts)

    event(alertRaised, Alert, "an alert was raised, by anyone")

    endpoint(raise, POST, "/alerts", "raises an alert and announces it") {
        body(text, Text)
        body(level, Level)
        answers(201, Alert)
        answers(400, Problem)
    }

    endpoint(listAlerts, GET, "/alerts", "the alerts, in the order they were raised") {
        query(level, Maybe(Level))  // only alerts of this level; all when absent
        answers(200, List(Alert))
    }

    example("an urgent alert") {
        call(raise, text = "Disk full", level = Urgent)
        see(raise.status, 201)
        see(raise.body.level, "Urgent")
        call(listAlerts, level = Urgent)
        see(listAlerts.body, rows = 1)
    }
}
