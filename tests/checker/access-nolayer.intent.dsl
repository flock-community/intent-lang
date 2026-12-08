app(AccessWithoutACaller) {
    purpose("An access block decides on a caller, so a layer must say who is calling.")
    language(2)

    profile(api)

    contract {
        endpoint(health, GET, "/health", "health")
    }

    access {  // expect: ACCESS
        rule("any caller may call @health")
        rule("any caller may call @health when that ticket is @Open")  // expect: NO_ROW
    }

    choice(Status, Open, Closed)

    record(Ticket) {
        has(id, Int)
        has(status, Status)
    }

    state {
        has(tickets, List(Ticket), listOf())
    }

    endpoint(health) {
        answer("200 with 'ok'")
    }

    example("health") {
        call(health, as("Ann"))  // expect: ACCESS
        see(health.status, 200)
    }
}
