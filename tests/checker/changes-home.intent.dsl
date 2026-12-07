app("ChangesHome") {
    purpose("A change rule's `a @Ticket` reads the rows of the one state list of Tickets.")
    language(2)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("archive", List(Ticket), listOf())
        has("count", Int, 0)
    }

    screen {
        text("shown", "{@count}")
    }

    always {
        rule("a @Ticket is never removed")  // expect: HOME
        rule("a @Ticket in @tickets is never removed")  // expect-not: HOME
        rule("a @Ticket's @subject in @archive never changes")  // expect-not: HOME
        rule("a @Ticket in @count is never removed")  // expect: TYPE
    }

    example("shown") {
        see(shown, "0")
    }
}
