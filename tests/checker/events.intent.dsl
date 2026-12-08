app(EventChecks) {
    language(2)
    profile(api)

    contract {
        event(counted, Int, "counted")
        event(counted, Int, "counted again")  // expect: DUPLICATE
        event(thing, Thing, "thing")

        endpoint(bump, POST, "/bump", "bump") {
            answers(200, Int)
        }
    }

    state {
        has(count, Int, 0)
    }

    record(Thing) {
        has(id, Int)
    }

    endpoint(bump) {
        step("increase @count by 1")
        step("publish @bumped with @count")  // expect: UNKNOWN_NAME
        step("answer 200 with count")
    }

    example("bump") {
        call(bump)
        see(counted.body, 1)
        see(counted.status, 200)  // expect: UNKNOWN_NAME
        see(thing.body.id, 1)
        see(thing.body.nope, 1)  // expect: UNKNOWN_NAME
        see(thing.body.id, "one")  // expect: STEP
    }
}
