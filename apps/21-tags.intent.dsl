app("Tags") {
    purpose("Tags, each value in its own row.")
    language(2)
    state {
        has("tags", List(Text), listOf())
        has("draft", Text, "")
    }

    screen {
        text("heading", "Tags")
        list("tags", of = Text)
        field("draft")
        button("add", "Add")
    }

    on(click, add) {
        if("@draft, trimmed, is blank") {
            stop
        }
        step("add @draft, trimmed, to the end of @tags")
        step("set @draft to ''")
    }

    example("adding tags") {
        type("yoga", into = draft)
        click(add)
        see(tags, rows = 1)
        type("pilates", into = draft)
        click(add)
        see(tags, rows = 2)
    }
}
