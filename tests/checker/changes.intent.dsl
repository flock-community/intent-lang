app("Changes") {
    purpose("Change rules: `always` sentences about the data before a step and after it.")
    language(2)

    choice("Status", Open, Solved, Closed)
    choice("Priority", Low, Urgent)
    choice("Decision", Pending, Approved, Rejected)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("status", Status)
        has("priority", Priority)
    }

    record("Expense") {
        has("id", Int)
        has("amount", Decimal)
        has("status", Decision)
    }

    record("Note") {
        has("text", Text)
    }

    record("Deposit") {
        has("id", Int)
        has("amount", Decimal)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("expenses", List(Expense), listOf())
        has("notes", List(Note), listOf())
        has("deposits", List(Deposit), listOf())
        has("tags", List(Text), listOf())
        has("balance", Decimal, 0)
        has("count", Int, 0)
        has("title", Text, "")
        has("lastSync", DateTime, date("2026-01-05T09:00"))
        has("lastSeen", Maybe(DateTime), nothing)
        has("done", Bool, false)
        has("old", Int, 0)
    }

    derive {
        let("gone", "the removed @tickets")  // expect: CHANGE
    }

    screen {
        text("shown", "{@count}")
        text("before", "{@count before}")  // expect: CHANGE
        button("x", "X")
    }

    on(click, x) {
        step("set @old to @count before")  // expect: CHANGE
        step("increase @count by 1")
        if("@title was 'a'") {  // expect: CHANGE
            stop
        }
    }

    always {
        rule("a @Ticket's @id never changes")  // expect: CHANGE
        rule("the @count never goes down")  // expect-not: TYPE
        rule("a @Ticket's @nope never changes")  // expect: UNKNOWN_NAME
        rule("a @Note's @text never changes")  // expect: NO_KEY
        rule("@title never goes down")  // expect: TYPE
        rule("@lastSync never goes down")  // expect-not: TYPE
        rule("@lastSeen never goes down")  // expect: NOTHING
        rule("@count never goes up")  // expect-not: TYPE
        rule("a @Ticket's @status only changes from @Open to @Urgent")  // expect: TYPE
        rule("a @Ticket's @status only changes from @Open to @Open")  // expect: TYPE
        rule("a @Ticket's @status only changes from @Open to @Solved, from @Open to @Solved")  // expect: DUPLICATE
        rule("a @Ticket's @subject only changes from @Open to @Solved")  // expect: TYPE
        rule("a @Ticket's @status only changes from @Open to @Solved, from @Solved to @Open or @Closed")  // expect-not: TYPE
        rule("@done only changes from false to true")  // expect-not: TYPE
        rule("an @Expense whose @status was @Approved never changes")  // expect-not: TYPE
        rule("an @Expense whose @status was @Urgent never changes")  // expect: TYPE
        rule("an @Expense is never removed")  // expect-not: HOME
        rule("@balance is never removed")  // expect: TYPE
        rule("an @Expense never goes down")  // expect: TYPE
        rule("a @Note is never removed")  // expect: NO_KEY
        rule("@balance is @balance before plus the sum of @amount over the new @deposits")  // expect-not: TYPE
        rule("@balance is @title before plus 1")  // expect: TYPE
        rule("every @status in the new @expenses is @Pending")  // expect-not: TYPE
        rule("the removed @notes is empty")  // expect: NO_KEY
        rule("every @amount in @deposits is at least @amount before")  // expect: NOTHING
        rule("@count is at least @count before")  // expect-not: NOTHING
        rule("the number of @tags is at least the number of @tags before")  // expect-not: TYPE
    }

    example("counting") {
        click(x)
        see(shown, "1")
    }
}
