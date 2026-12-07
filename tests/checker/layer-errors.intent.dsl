layer("test.broken") {
    language(2)

    param("keys", List(Text))  // expect: BAD_BINDING
    param("size", Nope, default = 1)  // expect: UNKNOWN_NAME

    beforeEveryRequest {
        step("every request passes on")
    }

    examplesWith {
        set(colour, "red")  // expect: UNKNOWN_NAME
    }

    example("steps") {
        request(GET, "/x")
        see(status, 200)
        click(part = "something")  // expect: STEP
        see(total, 3)  // expect: UNKNOWN_NAME
    }
}
