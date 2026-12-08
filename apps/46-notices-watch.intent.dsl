app(NoticesWatch) {
    purpose("A headless job: it counts the notices it hears and keeps the actions of the last one, as they came.")
    language(3)
    profile(job)

    uses(notify.noticesApi, as = notices, only = noticeCreated)

    examplesWith {
        wire(notices, "apps/api/notice-actions-api.intent.dsl")
    }

    state {
        stored(count, Int, 0)
        stored(last, Maybe(Json), nothing)
    }

    on(event, notices.noticeCreated) {
        step("increase @count by 1")
        step("set @last to its body's @actions")
    }

    example("the actions of the last notice are kept as they came") {
        call(notices.notify, title = "Server down", actions = listOf(recordOf(label = "Open", type = "open")))
        see(count, 1)
        see(last, listOf(recordOf(type = "open", label = "Open")))
    }
}
