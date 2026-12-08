app(ApiStart) {
    purpose("An api that would do something when it starts.")
    language(2)
    profile(api)

    contract {
        endpoint(count, GET, "/count", "the count") {
            answers(200, Int)
        }
    }

    state {
        stored(n, Int, 0)
    }

    on(start) {  // expect: NOT_YET
        step("increase @n by 1")
    }

    endpoint(count) {
        answer("200 with @n")
    }

    example("the count") {
        call(count)
        see(count.status, 200)
    }
}
