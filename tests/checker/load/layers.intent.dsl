app(LayerChecks) {
    language(3)
    profile(api)

    contract {
        endpoint(hello, GET, "/hello", "hello") {
            answers(200, Int)
        }
    }

    behind(cors, std.http.cors) {
        set(origin, "https://desk.example")  // expect: UNKNOWN_NAME
        set(maxAge, 1, 2)  // expect: BAD_BINDING
    }
    behind(auth, std.http.apiKey)  // expect: BAD_BINDING  # expect: NO_ACCESS (no language line: the current language)
    behind(nope, std.http.nothing)  // expect: UNKNOWN_NAME

    state {
        has(count, Int, 0)
    }

    endpoint(hello) {
        step("answer 200 with count")
    }

    example("hello") {
        call(hello, header(`x-api-key`, "k"))
        see(hello.status, 200)
        see(hello.header.vary, "origin")
        request(OPTIONS, "/hello", header(origin, "https://desk.example"))
        see(request.status, 204)
        see(request.nope, 1)  // expect: UNKNOWN_NAME
        call(hello)
        see(hello.body.nonsense, "x")  // expect: UNKNOWN_NAME
        see(hello.body.error, "x")
        see(hello.body, "ten")  // expect: STEP
    }
}
