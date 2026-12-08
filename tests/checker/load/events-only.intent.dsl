app(EventsOnly) {
    purpose("`only` covers events too: handling one it does not list is undeclared. A value from a bundle this file does not import is an import error.")
    language(2)

    uses(notify.alertsApi, as = alerts, only = raise)  // expect: UNDECLARED  # expect-not: UNUSED

    examplesWith {
        wire(alerts, "apps/api/alerts-api.intent.dsl")
    }

    state {
        has(count, Int, 0)
    }

    screen {
        text(count)
        button(send, "Send")
    }

    on(click, send) {
        step("call @alerts.raise with @text = 'Disk full' and @level = @Urgent")  // expect: IMPORT
    }

    on(answer, alerts.raise) {
        step("increase @count by 1")
    }

    on(event, alerts.alertRaised) {
        step("increase @count by 1")
    }

    example("sent") {
        click(send)
        see(count, 2)
    }
}
