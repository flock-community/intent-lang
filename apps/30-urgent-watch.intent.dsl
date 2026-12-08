app(UrgentWatch) {
    purpose("A headless job: it watches alerts and, for every urgent one, tells the on-call person by raising an info alert.")
    language(2)
    profile(job)
    import(notify.alerts)

    uses(notify.alertsApi, as = alerts, only = listOf(raise, alertRaised))

    examplesWith {
        wire(alerts, "apps/api/alerts-api.intent.dsl")
    }

    state {
        stored(passedOn, Int, 0)
        has(told, List(Text), listOf())
        has(problem, Text, "")
    }

    on(event, alerts.alertRaised) {
        if("its body's @level is @Urgent") {
            step("increase @passedOn by 1")
            step("add its body's @text to the end of @told")
            step("call @alerts.raise with @text = \"On-call told: {its body's @text}\" and @level = @Info")
        }
    }

    on(answer, alerts.raise) {
        if("its status is 201") {
            step("clear @problem")
        }
        else {
            step("set @problem to the error")
        }
    }

    example("an urgent alert is passed on") {
        call(alerts.raise, text = "Disk full", level = Urgent)
        see(passedOn, 1)
        see(told, rows = 1)
        see(problem, "")
    }

    example("info alerts are left alone") {
        call(alerts.raise, text = "Backup done", level = Info)
        see(passedOn, 0)
        see(told, rows = 0)
    }

    example("counted across a restart") {
        call(alerts.raise, text = "Disk full", level = Urgent)
        restart
        see(passedOn, 1)
        see(told, rows = 0)
    }
}
