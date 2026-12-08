contract(notify.noticesApi) {
    purpose("Notices and the actions the host offers with each. The service keeps the actions as they came: the host decides their shape.")
    language(3)

    record(Notice) {
        has(id, Int)
        has(title, Text)
        has(actions, Json)  // what the host offers with it; the host decides the shape
    }

    event(noticeCreated, Notice, "a notice was added, by anyone")

    endpoint(notify, POST, "/notices", "adds a notice with its actions as they came, and announces it") {
        body(title, Text)
        body(actions, Json)
        answers(201, Notice)
    }

    endpoint(latest, GET, "/notices/latest", "the notice that was added last") {
        answers(200, Notice)
        answers(404, Problem)
    }

    example("a notice is kept with its actions") {
        call(notify, title = "Server down", actions = listOf(recordOf(label = "Open", type = "open")))
        see(notify.status, 201)
        see(notify.body.title, "Server down")
        call(latest)
        see(latest.status, 200)
    }
}
