app("RefNav") {
    purpose("Following a reference: `its @ticket's @subject` reads the row the key points at, in the record's home list.")
    language(2)

    choice("Status", Open, Closed)
    choice("Level", Low, High)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("status", Status)
        has("customer", ref(Customer))
    }

    record("Customer") {
        key("code", Text)
        has("name", Text)
    }

    record("Comment") {
        has("id", Int)
        has("ticket", ref(Ticket))
        has("body", Text)
    }

    record("Country") {
        key("code", Text)
        has("name", Text)
    }

    record("Author") {
        has("id", Int)
        has("name", Text)
        has("country", ref(Country))
    }

    record("Book") {
        has("id", Int)
        has("title", Text)
        has("author", ref(Author))
    }

    record("Shelf") {
        has("id", Int)
        has("book", ref(Book))  // two lists of Book below: following it needs `in`
        has("pinned", ref(Book, in = books))
    }

    record("Loan") {
        has("id", Int)
        has("shelf", ref(Shelf, in = comments))  // expect: TYPE
    }

    state {
        has("tickets", List(Ticket)) {
            columns(id, subject, status, customer)
            row(1, "Cannot log in", Open, "ACME")
            row(1, "Twice", Open, "ACME")  // expect: DUPLICATE
        }
        has("customers", List(Customer)) {
            columns(code, name)
            row("ACME", "Acme Inc.")
        }
        has("comments", List(Comment), listOf())
        has("books", List(Book), listOf())
        has("archive", List(Book), listOf())
        has("shelves", List(Shelf), listOf())
        has("authors", List(Author), listOf())
        has("countries", List(Country), listOf())
        has("chosenBook", Maybe(Book), nothing)
        has("chosenComment", Maybe(ref(Comment)), nothing)
        has("chosenTicket", Maybe(ref(Ticket)), nothing)
        has("draft", Text, "")
        has("titles", List(Text), listOf())
    }

    derive {
        let("dutchBooks", "the @books whose @author's @country is 'NL'")
        let("wrongKey", "the @books whose @author's @country is 7")  // expect: TYPE
        let("byline", "@chosenBook's @author's @country's @name, or 'unknown' when there is none")
        let("bareByline", "@chosenBook's @author's @name")  // expect-not: NOTHING
        let("subjects", "@comments's @ticket's @subject")
        let("pinnedTitle", "the @title of the book whose @id is @chosenBook's @id, or '' when there is none")
        let("shelfTitle", List(Text), "@shelves's @book's @title")  // expect: HOME
        let("pinnedTitles", "@shelves's @pinned's @title")  // expect-not: HOME
        let("subjectOf", "the @subject of the ticket whose @id is @chosenTicket, or '' when there is none")  // expect: SPELLING
        let("customerName", "@chosenTicket's @customer's @name, or '(none)' when there is none")
    }

    screen {
        list("comments", of = Comment) {
            text("about", is = "\"on {its @ticket's @subject, or \"a removed ticket\" when there is none}\"")
            text("bare", is = "its @ticket's @subject")  // expect: NOTHING
            text("nope", is = "its @ticket's @body, or '' when there is none")  // expect: UNKNOWN_NAME
            text("other", is = "the @subject of its @ticket, or '(removed)' when there is none")  // expect-not: NOTHING
            button("close", "Close")
            button("closeBad", "Close")
            button("check", "Check")
            button("look", "Look")
        }
        button("pick", "Pick")
    }

    on(click, close) {
        if("that comment's @ticket exists") {
            step("set the @status of that ticket to @Closed")
            step("set @draft to that comment's @ticket's @subject")  // expect-not: NOTHING
        }
    }

    on(click, closeBad) {
        step("set that comment's @ticket's @status to @Closed")  // expect: NAV_WRITE
    }

    on(click, check) {
        if("that comment's @ticket does not exist") {
            step("set @draft to 'That ticket was removed'")
            stop
        }
        step("set that comment's @ticket's @status to @Closed")  // expect-not: NAV_WRITE
        step("set the @status of that ticket to @Open")
    }

    on(click, look) {
        if("@draft exists") {  // expect: TYPE
            stop
        }
        if("there is a @chosenBook") {
            step("set @draft to @chosenBook's @title")
        }
        if("its @ticket's @status is @Closed") {  // expect-not: NOTHING
            step("set @draft to 'closed'")
        }
        if("its @ticket's @status is @High") {  // expect: TYPE
            stop
        }
    }

    on(click, pick) {
        forEach("c", in = comments) {
            step("set @draft to @c's @ticket's @subject, or '' when there is none")
            if("@c's @ticket is @chosenComment") {  // expect: TYPE
                stop
            }
            if("@c's @ticket is @chosenTicket") {
                stop
            }
        }
        step("set @titles to @comments's @ticket's @subject")
        step("set @draft to @comments's @ticket's @subject")  // expect: TYPE
    }
}
