app("StructureApi") {
    purpose("An endpoint must answer on every path.")
    language(2)

    profile(api)

    state {
        has("count", Int, 0)
        has("body", Text, "")  // expect: RESERVED
    }

    endpoint("bump", POST, "/bump") {  // expect: NO_ANSWER
        returns(Int)
        if("@count is above 10") {
            answer("409 'Too many'")
        }
        step("increase @count by 1")
    }

    endpoint("read", GET, "/count") {
        answers(200, Int)
        else {  // expect: SYNTAX
            answer("200 with @count")
        }
        answer("200 with @count")
    }

    endpoint("stopInstead", PATCH, "/stop") {
        answers(200, Int)
        if("@count is above 5") {
            stop  // expect: STEP
        }
        answer("200 with @count")
    }

    endpoint("silent", PUT, "/silent") {
        answers(200, Int)
        answers(409, Problem)
        if("@count is above 1") {
            answer("409")  // expect: STEP
        }
        answer("200 with @count")
    }

    endpoint("item", GET, "/items/{id}") {
        path("id", Int)
        answers(200, Int)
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
