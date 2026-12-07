app("Notices") {
    purpose("Send a notice with the actions this app offers, and see every notice, also those others send; the actions of the last one are kept as they came.")
    language(2)

    uses(notify.noticesApi, as = notices, only = listOf(notify, noticeCreated)) {
        testedWith("apps/api/notice-actions-api.intent.dsl")
    }

    record("Action") {
        has("label", Text)
        has("type", Text)
    }

    state {
        has("draft", Text, "")
        has("actions", List(Action)) {
            columns(label, type)
            row("Open", "open")
        }
        stored("shown", List(Notice), listOf())
        stored("last", Maybe(Json), nothing)
    }

    screen {
        field("draft", "Notice")
        button("send", "Send") {
            enabledWhen("@draft is not blank")
        }
        list("shown", of = Notice) {
            text("title")
        }
    }

    on(click, send) {
        step("call @notices.notify with @title = @draft trimmed and @actions = @actions")
    }

    on(answer, of = notices.notify) {
        if("its status is 201") {
            step("clear @draft")
        }
    }

    on(event, of = notices.noticeCreated) {
        step("add its body to the end of @shown")
        step("set @last to its body's @actions")
    }

    example("a notice is sent with its actions") {
        see(send, disabled)
        type("Server down", into = draft)
        click(send)
        see(shown, rows = 1)
        see(title, "Server down", row = 1)
        restart
        see(shown, rows = 1)
    }
}
