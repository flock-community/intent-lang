app("AlertsApi") {
    purpose("An alert service for tests and demos: it keeps alerts and announces each one.")
    language(2)

    import(notify.alerts)

    implements(notify.alertsApi)

    state {
        stored("alerts", List(Alert), listOf())
    }

    endpoint("raise") {
        if("@text, trimmed, is blank") {
            answer("400 'Text is required'")
        }
        step("add an @Alert to the end of @alerts with @id = the highest @id in @alerts + 1, or 1 when there is none, @text trimmed and the given @level")
        step("publish @alertRaised with the new alert")
        answer("201 with the new alert")
    }

    endpoint("listAlerts") {
        if("there is a @level") {
            answer("200 with the @alerts whose @level is @query.level")
        }
        answer("200 with @alerts")
    }

    example("levels, filtered") {
        call(raise, text = "Backup done", level = Info)
        call(raise, text = "Disk full", level = Urgent)
        see(raise.body.id, 2)
        see(raise.body.level, "Urgent")
        call(listAlerts, level = Info)
        see(listAlerts.body, rows = 1)
        see(listAlerts.body[1].text, "Backup done")
        call(listAlerts)
        see(listAlerts.body, rows = 2)
    }

    example("text is required") {
        call(raise, text = "  ", level = Info)
        see(raise.status, 400)
        see(raise.body.error, "Text is required")
    }
}
