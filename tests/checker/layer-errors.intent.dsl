layer(test.broken) {
    language(2)

    contract {
        param(keys, List(Text), "the keys that may call")  // expect: BAD_BINDING
        param(size, Nope, "how many", default = 1)  // expect: UNKNOWN_NAME
        param(depth, Int)  // expect: SYNTAX
        provides(caller, Text, "who is calling")
        provides(role, Text)  // expect: SYNTAX
        step("every request passes on")  // expect: SYNTAX
    }

    param(late, Int, default = 2)  // expect: SYNTAX
    provides(tenant, Text)  // expect: SYNTAX

    beforeEveryRequest {
        step("every request passes on")
    }

    examplesWith {
        set(colour, "red")  // expect: UNKNOWN_NAME
    }

    example("steps") {
        request(GET, "/x")
        see(status, 200)
        click(something)  // expect: STEP
        see(total, 3)  // expect: UNKNOWN_NAME
    }
}
