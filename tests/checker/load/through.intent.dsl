app("ThroughChecks") {
    language(2)

    uses(support.deskApi, as = desk) {
        testedWith("apps/api/desk-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, password)  // expect: UNKNOWN_NAME
            set(colour, "red")  // expect: UNKNOWN_NAME
        }
    }

    uses(support.ticketsApi, as = tickets) {
        through(std.http.cors)  // expect: BAD_BINDING
    }

    state {
        has("count", Int, 0)
    }

    screen {
        text("shown", "{count}")
    }

    example("nothing") {
        see(shown, "0")
    }
}
