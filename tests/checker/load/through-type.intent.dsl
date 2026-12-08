app(ThroughTypeChecks) {
    language(3)

    uses(support.deskApi, as = desk) {
        through(std.http.sendKey) {
            set(key, count)  // expect: BAD_BINDING
        }
    }

    examplesWith {
        wire(desk, "apps/api/desk-api.intent.dsl")
    }

    state {
        has(count, Int, 0)
    }

    screen {
        text(shown, "{count}")
    }

    example("nothing") {
        see(shown, "0")
    }
}
