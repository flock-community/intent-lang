app(JsonApiChecks) {
    purpose("1.1: an example compares a Json as JSON with a record or list literal; another type keeps only `{}`.")
    language(3)
    profile(api)

    contract {
        endpoint(notify, POST, "/notices", "notify") {
            body(title, Text)
            body(actions, Json)
            answers(201, Notice)
        }
    }

    record(Notice) {
        has(id, Int)
        has(title, Text)
        has(actions, Json)
    }

    state {
        stored(notices, List(Notice), listOf())
    }

    endpoint(notify) {
        step("add a notice with the next @id, @title and @actions to @notices")
        step("answer 201 with that notice")
    }

    example("a notice carries its actions") {
        call(notify, title = "Server down", actions = listOf(recordOf(type = "open", label = "Open")))
        see(notify.status, 201)
        see(notify.body.actions, listOf(recordOf(label = "Open", type = "open")))  // expect-not: SYNTAX
        see(notify.body.title, listOf(recordOf(label = "Open", type = "open")))  // expect: TYPE
    }
}
