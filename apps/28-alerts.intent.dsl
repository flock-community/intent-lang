app("AlertsUi") {
    purpose("Raise an alert with a level and see every alert, also those others raise.")
    purpose("The service names the levels in lower case on the wire; the screen shows them as the spec names them.")
    language(2)
    import(notify.alerts)

    uses(notify.alertsApi, as = alerts, only = listOf(raise, listAlerts, alertRaised)) {
        testedWith("apps/api/alerts-api.intent.dsl")
    }

    state {
        has("rows", List(Alert), listOf())
        has("draft", Text, "")
        has("chosen", Level, Info)
        has("urgentOnly", Bool, false)
    }

    screen {
        field("draft", "Alert")
        select("chosen")
        button("raise", "Raise") {
            enabledWhen("@draft is not blank")
        }
        checkbox("urgentOnly", "Only urgent")
        list("rows", of = Alert) {
            text("text")
            text("level")
        }
    }

    on(start) {
        step("call @alerts.listAlerts")
    }

    on(toggle, urgentOnly) {
        if("@urgentOnly") {
            step("call @alerts.listAlerts with @level = @Urgent")
        }
        else {
            step("call @alerts.listAlerts")
        }
    }

    on(answer, of = alerts.listAlerts) {
        if("its status is 200") {
            step("set @rows to its body")
        }
    }

    on(click, raise) {
        step("call @alerts.raise with @text = @draft and @level = @chosen")
    }

    on(answer, of = alerts.raise) {
        if("its status is 201") {
            step("clear @draft")
        }
    }

    on(event, of = alerts.alertRaised) {
        if("no row in @rows has its body's @id") {
            step("add its body to the end of @rows")
        }
    }

    example("raising an urgent alert") {
        see(raise, disabled)
        see(urgentOnly, unchecked)
        type("Disk full", into = draft)
        choose(Urgent, in = chosen)
        click(raise)
        see(rows, rows = 1)
        see(level, "Urgent", row = 1)
        see(draft, "")
    }

    example("only urgent ones") {
        call(alerts.raise, text = "Backup done", level = Info)
        call(alerts.raise, text = "Disk full", level = Urgent)
        see(rows, rows = 2)
        toggle(urgentOnly)
        see(rows, rows = 1)
        see(text, "Disk full", row = 1)
    }
}
