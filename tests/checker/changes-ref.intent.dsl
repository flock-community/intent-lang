app("ChangeThroughRef") {
    purpose("v73: a change rule's subject is a field of the record's own rows, never a hop through a reference.")
    language(2)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
    }

    record("Comment") {
        has("id", Int)
        has("ticket", ref(Ticket))
        has("body", Text)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("comments", List(Comment), listOf())
        has("chosen", Maybe(Comment), nothing)
    }

    screen {
        text("count", "{the number of @comments}")
    }

    always {
        rule("a @Comment's @ticket's @subject never changes")  // expect: CHANGE
        rule("@chosen's @ticket's @subject never changes")  // expect: CHANGE
        rule("a @Ticket's @subject never changes")  // expect-not: CHANGE
        rule("a @Comment's @body never changes")  // expect-not: CHANGE
    }
}
