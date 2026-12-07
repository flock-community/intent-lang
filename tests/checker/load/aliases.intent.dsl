app("AliasChecks") {
    language(2)

    import(support.tickets.Ticket, as = Issue)

    state {
        has("issues", List(Issue), listOf())
        has("rows", List(Ticket), listOf())  // expect: UNKNOWN_NAME
    }

    screen {
        heading("Issues")
        list("issues", of = Issue) {
            text("subject")
        }
    }
}
