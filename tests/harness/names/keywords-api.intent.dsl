app(KeywordsApi) {
    purpose("An api whose params and fields are named like keywords.")
    language(2)
    profile(api)

    contract {
        endpoint(add, POST, "/classes", "add") {
            body(type, Text)
            body(in, Int)
            answers(201, Class)
        }

        endpoint(of, GET, "/classes/{new}", "of") {
            path(new, Int)
            answers(200, Class)
            answers(404, Problem)
        }
    }

    record(Class) {
        has(id, Int)
        has(type, Text)
        has(in, Int, 0)
        has(new, Bool, false)
    }

    state {
        stored(class, List(Class), listOf())
    }

    endpoint(add) {
        step("add a @Class to the end of @class with @id = the highest @id in @class + 1, or 1 when there is none, @type = @body.type, @in = @body.in")
        answer("201 with the new class")
    }

    endpoint(of) {
        if("there is no class in @class whose @id is @path.new") {
            answer("404 'No such class'")
        }
        answer("200 with that class")
    }

    example("adding") {
        call(add, type = "a", in = 2)
        see(add.status, 201)
        see(add.body.type, "a")
        call(of, new = 1)
        see(of.body.in, 2)
    }
}
