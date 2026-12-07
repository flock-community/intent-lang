app("FitChecks") {
    purpose("References fit where they are used: the pairs a phrase relates are held to their types.")
    language(2)

    refined("Email", Text, matching = "[^@]+@[^@]+")
    choice("Status", Open, Done)
    choice("Level", Info, Urgent)

    record("Ticket") {
        has("id", Int)
        has("title", Text)
        has("status", Status)
    }

    record("Comment") {
        has("id", Int)
        has("ticket", ref(Ticket))
        has("body", Text)
    }

    record("Person") {
        has("name", Text)
        has("email", Email)
    }

    state {
        has("tickets", List(Ticket), listOf())
        has("people", List(Person), listOf())
        has("count", Int, 0)
        has("total", Decimal, 0)
        has("draft", Text, "")
        has("status", Status, Open)
        has("picked", Maybe(Ticket), nothing)
        has("mail", Email, "a@b")
        has("tags", List(Text), listOf())
        has("comments", List(Comment)) {  // expect: UNKNOWN_NAME
            columns(id, ticket, body)
            row(1, 1, "First")
            row(2, 9, "Lost")
        }
        has("chosenTicket", ref(Ticket), 1)
        has("chosenComment", ref(Comment), 1)
        has("seeded", List(Ticket)) {
            columns(id, title, status)
            row(1, "One", Open)
        }
    }

    derive {
        let("openTickets", "the @tickets whose @status is @Open")
        let("openCount", Int, "the number of @openTickets")
        let("wrongCount", Text, "the number of @tickets")  // expect: TYPE
        let("first", "the ticket whose @id is 1, or nothing when there is none")
    }

    screen {
        text("count")
        list("tickets", of = Ticket) {
            text("title")
            button("close", "Close") {
                enabledWhen("@status is @Open")
            }
        }
        list("comments", of = Comment) {
            text("body")
            button("jump", "Jump")
        }
        button("a", "A")
        button("b", "B")
        button("r", "Relations")
        button("ops", "Operators")
    }

    on(click, a) {
        step("increase @count by 1")
        step("set @total to @count")
        step("set @count to @count plus 1")
        step("set @draft to @mail")
        step("set @mail to @draft")
        step("set @status to @Done")
        step("add @draft to the end of @tags")
        if("there is a @picked") {
            step("set @draft to @picked's @title")
        }
        forEach("t", in = tickets, whose = "@t's @status is @Open") {
            step("set @draft to @t's @title")
        }
    }

    on(click, b) {
        step("increase @draft by 1")  // expect: TYPE
        step("set @count to @draft")  // expect: TYPE
        step("set @count to @total")  // expect: TYPE
        step("set @status to @Urgent")  // expect: TYPE
        step("add @count to the end of @tags")  // expect: TYPE
        step("remove the tickets whose @status is @Urgent from @tickets")  // expect: TYPE
        step("set @draft to the @email of the ticket whose @id is 1, or '' when there is none")  // expect: UNKNOWN_NAME
        forEach("t", in = tickets) {
            step("set @draft to @t's @name")  // expect: UNKNOWN_NAME
        }
    }

    on(click, r) {
        step("set @chosenTicket to @chosenComment")  // expect: TYPE
        step("set @count to @openTickets")  // expect: TYPE
        step("set @draft to the @title of the ticket whose @id is @chosenTicket, or '' when there is none")
        step("set @draft to the @title of the ticket whose @id is @chosenComment, or '' when there is none")  // expect: TYPE
        step("add a @Comment to the end of @comments with @id = 3, @ticket = @chosenTicket and @body = @draft")
        step("add a @Comment to the end of @comments with @id = 4, @ticket = @draft and @body = 'x'")  // expect: TYPE
        step("add a @Comment to the end of @comments with @id = 5, @nope = 1 and @body = 'x'")  // expect: UNKNOWN_NAME
        step("add a @Ticket to the end of @tickets with @id = 6, @title = 't' and @status @Urgent")  // expect: TYPE
        step("add a @Ticket to the end of @comments with @id = 7, @title = 't' and @status @Open")  // expect: TYPE
        if("@draft is above 3") {  // expect: TYPE
            stop
        }
        if("@count is @draft") {  // expect: TYPE
            stop
        }
        forEach("c", in = comments) {
            step("set @draft to @c's @ticket's @title")  // expect: NOTHING  # expect: HOME
            step("set @draft to @c's @body")
        }
    }

    on(click, ops) {
        step("set @count to the number of @tickets")
        step("set @total to the sum of @tickets's @id")
        step("set @total to @count divided by 2")
        step("set @count to @count divided by 2, rounded down")
        step("set @draft to @draft trimmed")
        step("set @total to @draft read as a decimal, rounded to cents")
        step("set @count to @draft plus 1")  // expect: TYPE
        step("set @count to the number of @draft")  // expect: TYPE
        step("set @draft to @count trimmed")  // expect: TYPE
        step("set @count to @count divided by 2")  // expect: TYPE
        step("set @draft to nothing")  // expect: NOTHING
        step("set @count to the sum of @tickets's @title")  // expect: TYPE
        if("@tags is empty") {
            stop
        }
        if("@count is empty") {  // expect: TYPE
            stop
        }
        if("the number of @tickets is above @draft") {  // expect: TYPE
            stop
        }
        step("set @count to 1, @total to 2 and @status to @Done")
        step("set @count to 1, @draft to 2 and @total to 3")  // expect: TYPE
        step("set @total to the sum of @id over @tickets")
        step("set @total to the sum of @title over @tickets")  // expect: TYPE
        if("there are at least 2 @tickets") {
            stop
        }
        if("there are 3 @count") {  // expect: TYPE
            stop
        }
        if("@mail is a valid @Email") {
            stop
        }
        if("@count is a valid @Email") {  // expect: TYPE
            stop
        }
        if("@count is below 1 or above 10") {
            stop
        }
        if("@draft is below 1 or above 10") {  // expect: TYPE
            stop
        }
        if("@count is 3 or more") {
            stop
        }
        if("@draft is 3 or more") {  // expect: TYPE
            stop
        }
        step("set @count to the highest @id in @tickets + 1, or 1 when there is none")
        step("set @draft to the @title of the ticket whose @id is 1, or 'none' when there is none")
        step("set @total to the sum of the @id of all @tickets")
        step("set @total to the sum of the @title of all @tickets")  // expect: TYPE
    }

    on(click, jump) {
        step("set @draft to the @title of the ticket whose @id is @id, or '' when there is none")  // expect: TYPE
    }

    on(click, close) {
        step("set the @status of that ticket to @Done")
    }

    example("fits") {
        click(a)
        see(count, 2)
    }
}
