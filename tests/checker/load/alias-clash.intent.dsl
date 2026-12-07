app("AliasClash") {
    language(2)

    import(support.tickets)
    import(support.tickets.Ticket, as = Comment)  // expect: DUPLICATE

    state {
        has("rows", List(Comment), listOf())
    }

    screen {
        heading("Rows")
    }
}
