app("ThroughTypeChecks") {
    language(2)

    uses(support.deskApi, as = desk) {
        testedWith("apps/api/desk-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, count)  // expect: BAD_BINDING
        }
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
