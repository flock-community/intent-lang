app(StructureApi) {
    purpose("An endpoint must answer on every path.")
    language(3)

    profile(api)

    contract {
        endpoint(bump, POST, "/bump", "bump") {
            returns(Int)
        }

        endpoint(read, GET, "/count", "read") {
            answers(200, Int)
        }

        endpoint(stopInstead, PATCH, "/stop", "stop instead") {
            answers(200, Int)
        }

        endpoint(silent, PUT, "/silent", "silent") {
            answers(200, Int)
            answers(409, Problem)
        }

        endpoint(item, GET, "/items/{id}", "item") {
            path(id, Int)
            answers(200, Int)
        }
    }

    state {
        has(count, Int, 0)
        has(body, Text, "")  // expect: RESERVED
    }

    endpoint(bump) {  // expect: NO_ANSWER
        if("@count is above 10") {
            answer("409 'Too many'")
        }
        step("increase @count by 1")
    }

    endpoint(read) {
        else {  // expect: SYNTAX
            answer("200 with @count")
        }
        answer("200 with @count")
    }

    endpoint(stopInstead) {
        if("@count is above 5") {
            stop  // expect: STEP
        }
        answer("200 with @count")
    }

    endpoint(silent) {
        if("@count is above 1") {
            answer("409")  // expect: STEP
        }
        answer("200 with @count")
    }

    endpoint(item) {
        if("@path.id is above 0") {
            answer("200 with @path.id")
        }
        answer("200 with @path.nope")  // expect: UNKNOWN_NAME
    }

    example("bump") {
        call(bump)
        call(read)
        see(read.status, 200)
    }
}
