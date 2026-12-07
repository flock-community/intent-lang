app("Library") {
    purpose("A neighbourhood library desk. The librarian picks a member, sees their loans, and lends or takes back books.")
    purpose("A member can borrow a book when a copy is available and they have fewer than 3 books out; otherwise the loan is refused with the reason.")
    purpose("There is no real clock: the librarian advances the day number by one. Loans are due 14 days after they were made; overdue loans stand out and are counted at the top.")
    language(2)

    import(ui.admin)
    import(std.list)
    import(std.feedback)

    component("DueBadge", "Tinted per text: a text that starts with \"Overdue\" in danger, any other text in neutral.", as = badge)
    component("MemberCard", "The member's name as a semibold line, the member number and the loan count as muted lines below it.", as = card)

    record("Book") {
        has("title", Text)  // unique; loans refer to a book by its title
        has("author", Text)
        has("copies", Int)  // copies the library owns
    }

    record("Member") {
        has("number", Int)  // the member number, unique; loans refer to a member by it
        has("name", Text)  // unique; the member picker shows names
    }

    record("Loan") {
        has("id", Int)
        has("book", Text)  // the title of the lent book
        has("member", Int)  // the number of the member who has it
        has("lentOn", Int)  // the day number the loan was made
        has("due", Int)  // lentOn + 14
    }

    state {
        has("today", Int, 20)  // the current day number; only the "Next day" button changes it
        has("books", List(Book)) {
            columns(title, author, copies)
            row("Beloved", "Toni Morrison", 2)
            row("Dune", "Frank Herbert", 2)
            row("Emma", "Jane Austen", 1)
            row("Hamlet", "William Shakespeare", 1)
            row("Jane Eyre", "Charlotte Bronte", 2)
            row("Middlemarch", "George Eliot", 1)
            row("Moby-Dick", "Herman Melville", 1)
            row("Persuasion", "Jane Austen", 2)
            row("Pride and Prejudice", "Jane Austen", 3)
            row("The Hobbit", "J. R. R. Tolkien", 2)
            row("Ulysses", "James Joyce", 1)
            row("Wuthering Heights", "Emily Bronte", 2)
        }
        has("members", List(Member)) {
            columns(number, name)
            row(101, "Ann Jansen")
            row(102, "Ben de Vries")
            row(103, "Carla Smit")
            row(104, "Daan Bakker")
            row(105, "Eva Visser")
        }
        has("loans", List(Loan)) {
            columns(id, book, member, lentOn, due)
            row(1, "Dune", 101, 8, 22)
            row(2, "Emma", 101, 15, 29)
            row(3, "Beloved", 102, 18, 32)
            row(4, "Hamlet", 102, 18, 32)
            row(5, "Ulysses", 102, 19, 33)
            row(6, "Middlemarch", 103, 10, 24)
        }
        has("nextLoanId", Int, 7)
        has("search", Text, "")
        has("chosen", Maybe(Text), nothing)  // the name of the picked member; nothing: nobody is picked
    }

    derive {
        let("matching", "the @books whose @title or @author contains @search trimmed, ignoring upper and lower case, in list order; all @books when @search is blank")
        let("chosenMember", "the member whose @name is @chosen")
        let("chosenLoans", "the @loans whose member is the @number of @chosenMember, earliest @due first, ties by lowest @id")
        let("chosenCount", "the number of @chosenLoans")
        let("overdueLoans", "the @loans whose @due is below @today, earliest @due first, ties by lowest @id")
        let("overdueCount", "the number of @overdueLoans")
        let("onLoanCount", "the number of @loans")
    }

    screen {
        section("top", as = header) {
            heading("Neighbourhood library")
            text("todayLabel", "Day {today}", as = badge)
            button("nextDay", "Next day", as = secondary)
        }

        section("stats", as = grid) {
            section("overdueStat", as = StatCard) {
                text("overdueLabel", "Overdue loans")
                text("overdueValue", is = "@overdueCount", as = stat) {
                    look("In the danger colour when it is above 0, otherwise in the normal heading colour.")
                }
            }
            section("onLoanStat", as = StatCard) {
                text("onLoanLabel", "Books on loan")
                text("onLoanValue", is = "@onLoanCount", as = stat)
            }
        }

        section("desk", as = row) {
            section("catalogue", as = card) {
                section("catalogueBar", as = toolbar) {
                    text("catalogueTitle", "Books", as = title)
                    field("search", "Search title or author", as = search)
                }
                list("shown", of = Book, is = "@pager.visible", as = table) {
                    text("title")
                    text("author") {
                        look("Muted.")
                    }
                    text("availability", is = "'{a} of {its @copies} available', where a is its @copies minus the number of @loans whose book is its @title", as = badge) {
                        look("Success-tinted when at least one copy is available; neutral when none are.")
                    }
                    button("lend", "Lend", as = secondary) {
                        visibleWhen("there is a @chosen")
                    }
                }
                section("noBooks", as = EmptyState) {
                    visibleWhen("@matching is empty")
                    text("noBooksTitle", "No books found")
                    text("noBooksHint", "Try another title or author.")
                }
                use("pager", Pager) {
                    set(items, matching)
                    set(size, 5)
                    visibleWhen("@matching is not empty")
                }
            }

            section("memberPanel", as = card) {
                text("memberPanelTitle", "Member", as = title)
                select("chosen", from = members.name, as = dropdown)
                button("clearMember", "Clear", as = ghost) {
                    visibleWhen("there is a @chosen")
                }
                section("noMember", as = EmptyState) {
                    visibleWhen("there is no @chosen")
                    text("noMemberTitle", "No member picked")
                    text("noMemberHint", "Pick a member to see their loans and lend books.")
                }
                section("memberInfo", as = MemberCard) {
                    visibleWhen("there is a @chosenMember")
                    text("memberName", is = "the @name of @chosenMember")
                    text("memberNumber", is = "'Member #{number}', where @number is the @number of @chosenMember")
                    text("memberCount", "{chosenCount} of 3 books out")
                }
                list("memberLoans", of = Loan, is = "@chosenLoans", as = table) {
                    visibleWhen("there is a @chosen")
                    look("Rows of overdue loans (its due below today) have a light danger background.")
                    text("book")
                    text("loanDue", is = "'Overdue, was due day {its @due}' when its @due is below @today, otherwise 'Due day {its @due}'", as = DueBadge)
                    button("takeBack", "Take back", as = secondary)
                }
                text("noLoans", "No books out.", as = caption) {
                    visibleWhen("there is a @chosen and @chosenLoans is empty")
                }
            }
        }

        section("overdue", as = card) {
            visibleWhen("@overdueLoans is not empty")
            text("overdueTitle", "Overdue loans", as = title)
            list("overdueList", of = Loan, is = "@overdueLoans", as = table) {
                look("Every row has a light danger background.")
                text("overdueBook", is = "its book")
                text("overdueWho", is = "the @name of the member whose @number is its member, or '' when there is none")
                text("overdueDue", "Overdue, was due day {its @due}", as = DueBadge)
            }
        }

        use("toast", Toast)
    }

    on(click, nextDay) {
        step("increase @today by 1")
        step("set @toast.message to 'It is now day {today}'")
    }

    on(type, search) {
        step("set @pager.page to 1")
    }

    on(choose, chosen) {
        if("there is a @chosen") {
            step("set @toast.message to 'Showing loans of {@chosen}'")
        }
    }

    on(click, clearMember) {
        step("clear @chosen")
        step("set @toast.message to 'No member picked'")
    }

    on(click, lend) {
        if("there is no @chosenMember") {
            stop
        }
        if("@chosenLoans has a loan whose book is that book's @title") {
            step("set @toast.message to \"Cannot lend {that book's @title}: {@chosenMember's @name} already has it\"")
            stop
        }
        if("that book's @copies minus the number of @loans whose book is that book's @title is 0 or less") {
            step("set @toast.message to \"Cannot lend {that book's @title}: no copies left\"")
            stop
        }
        if("@chosenCount is 3 or more") {
            step("set @toast.message to \"Cannot lend {that book's @title}: {@chosenMember's @name} already has 3 books out\"")
            stop
        }
        step("add a @Loan to @loans with @id @nextLoanId, book that book's @title, member the @number of @chosenMember, @lentOn @today and @due 14 days after @today")
        step("increase @nextLoanId by 1")
        step("set @toast.message to \"Lent {that book's @title} to {@chosenMember's @name}, due day {14 days after @today}\"")
    }

    on(click, takeBack) {
        step("remove that loan from @loans")
        step("set @toast.message to \"{that loan's book} returned by {the @name of the member whose @number is that loan's member, or \"a member\" when there is none}\"")
    }

    rules {
        rule("A book never has more @loans than its @copies: the 'n of m available' @number in availability never goes below 0.")
        rule("A member never has more than 3 @loans.")
        rule("A loan is overdue when its @due is below @today; on its @due day itself it is not yet overdue.")
        rule("Only nextDay changes @today, always by exactly 1.")
    }

    always {
        see(shown, rows = atMost(5))
        see(memberLoans, rows = atMost(3))
    }

    example("the first page of the catalogue") {
        see(todayLabel, "Day 20")
        see(overdueValue, 0)
        see(onLoanValue, 6)
        see(shown, rows = 5)
        see(title, "Beloved", row = 1)
        see(availability, "1 of 2 available", row = 1)
        see(availability, "0 of 1 available", row = 3)
        see(availability, "2 of 2 available", row = 5)
        see(pager.pageInfo, "Page 1 of 3")
        see(pager.previous, disabled)
        see(lend, hidden, row = 1)
        see(noMemberTitle, "No member picked")
        see(overdue, hidden)
        snapshot("catalogue, nobody picked")
    }

    example("paging through twelve books") {
        click(pager, part = "next")
        see(title, "Middlemarch", row = 1)
        see(pager.pageInfo, "Page 2 of 3")
        click(pager, part = "next")
        see(shown, rows = 2)
        see(title, "Wuthering Heights", row = 2)
        see(availability, "0 of 1 available", row = 1)
        see(pager.next, disabled)
        click(pager, part = "previous")
        see(pager.pageInfo, "Page 2 of 3")
    }

    example("search by author") {
        type("austen", into = search)
        see(shown, rows = 3)
        see(title, "Emma", row = 1)
        see(author, "Jane Austen", row = 1)
        see(title, "Pride and Prejudice", row = 3)
        see(availability, "3 of 3 available", row = 3)
        see(pager.pageInfo, "Page 1 of 1")
    }

    example("spaces around the search are ignored") {
        type(" austen ", into = search)
        see(shown, rows = 3)
    }

    example("search by title jumps back to page 1") {
        click(pager, part = "next")
        type("Hobbit", into = search)
        see(shown, rows = 1)
        see(title, "The Hobbit", row = 1)
        see(pager.pageInfo, "Page 1 of 1")
    }

    example("search with no result") {
        type("zzz", into = search)
        see(noBooksTitle, "No books found")
        see(noBooksHint, "Try another title or author.")
        see(shown, rows = 0)
        snapshot("no books found")
    }

    example("picking a member shows their loans") {
        choose("Ann Jansen", in = chosen)
        see(toast.message, "Showing loans of Ann Jansen")
        see(memberName, "Ann Jansen")
        see(memberNumber, "Member #101")
        see(memberCount, "2 of 3 books out")
        see(memberLoans, rows = 2)
        see(book, "Dune", row = 1, of = memberLoans)
        see(loanDue, "Due day 22", row = 1)
        see(loanDue, "Due day 29", row = 2)
        see(lend, shown, row = 1)
        snapshot("member picked")
    }

    example("clearing the member") {
        choose("Ann Jansen", in = chosen)
        click(clearMember)
        see(toast.message, "No member picked")
        see(noMemberTitle, "No member picked")
        see(lend, hidden, row = 1)
        see(memberLoans, hidden)
        see(clearMember, hidden)
    }

    example("already having it wins over no copies left") {
        choose("Ann Jansen", in = chosen)
        click(lend, row = "Emma")
        see(toast.message, "Cannot lend Emma: Ann Jansen already has it")
    }

    example("a member without loans") {
        choose("Eva Visser", in = chosen)
        see(memberCount, "0 of 3 books out")
        see(memberLoans, rows = 0)
        see(noLoans, "No books out.")
    }

    example("borrowing a book") {
        choose("Carla Smit", in = chosen)
        click(lend, row = "Jane Eyre")
        see(toast.message, "Lent Jane Eyre to Carla Smit, due day 34")
        see(availability, "1 of 2 available", row = 5)
        see(memberCount, "2 of 3 books out")
        see(memberLoans, rows = 2)
        see(book, "Jane Eyre", row = 2, of = memberLoans)
        see(loanDue, "Due day 34", row = 2)
        see(onLoanValue, 7)
        snapshot("after lending")
    }

    example("no copies left") {
        choose("Eva Visser", in = chosen)
        click(lend, row = "Emma")
        see(toast.message, "Cannot lend Emma: no copies left")
        see(availability, "0 of 1 available", row = 3)
        see(memberLoans, rows = 0)
        see(onLoanValue, 6)
    }

    example("the last copy goes, then none are left") {
        choose("Eva Visser", in = chosen)
        click(lend, row = "Dune")
        see(availability, "0 of 2 available", row = 2)
        choose("Daan Bakker", in = chosen)
        click(lend, row = "Dune")
        see(toast.message, "Cannot lend Dune: no copies left")
        see(memberCount, "0 of 3 books out")
    }

    example("the 3-book limit") {
        choose("Ben de Vries", in = chosen)
        see(memberCount, "3 of 3 books out")
        click(lend, row = "Jane Eyre")
        see(toast.message, "Cannot lend Jane Eyre: Ben de Vries already has 3 books out")
        see(memberLoans, rows = 3)
        see(availability, "2 of 2 available", row = 5)
        see(onLoanValue, 6)
    }

    example("the same book twice is refused") {
        choose("Ann Jansen", in = chosen)
        click(lend, row = "Dune")
        see(toast.message, "Cannot lend Dune: Ann Jansen already has it")
        see(memberCount, "2 of 3 books out")
    }

    example("returning a book makes the copy available") {
        choose("Ben de Vries", in = chosen)
        click(takeBack, row = "Hamlet")
        see(toast.message, "Hamlet returned by Ben de Vries")
        see(memberCount, "2 of 3 books out")
        see(availability, "1 of 1 available", row = 4)
        see(onLoanValue, 5)
        click(lend, row = "Jane Eyre")
        see(toast.message, "Lent Jane Eyre to Ben de Vries, due day 34")
        see(memberCount, "3 of 3 books out")
    }

    example("advancing days makes loans overdue") {
        click(nextDay)
        see(todayLabel, "Day 21")
        see(toast.message, "It is now day 21")
        click(nextDay)
        see(todayLabel, "Day 22")
        see(overdueValue, 0)
        see(overdue, hidden)
        click(nextDay)
        see(todayLabel, "Day 23")
        see(overdueValue, 1)
        see(overdueList, rows = 1)
        see(overdueBook, "Dune", row = 1)
        see(overdueWho, "Ann Jansen", row = 1)
        see(overdueDue, "Overdue, was due day 22", row = 1)
        choose("Ann Jansen", in = chosen)
        see(loanDue, "Overdue, was due day 22", row = 1)
        see(loanDue, "Due day 29", row = 2)
        snapshot("an overdue loan")
        click(nextDay)
        click(nextDay)
        see(todayLabel, "Day 25")
        see(overdueValue, 2)
        see(overdueBook, "Middlemarch", row = 2)
        see(overdueWho, "Carla Smit", row = 2)
    }

    example("a new loan is due 14 days after the day it was made") {
        click(nextDay)
        click(nextDay)
        choose("Daan Bakker", in = chosen)
        click(lend, row = "Jane Eyre")
        see(toast.message, "Lent Jane Eyre to Daan Bakker, due day 36")
        see(loanDue, "Due day 36", row = 1)
    }

    example("returning an overdue book lowers the count") {
        click(nextDay)
        click(nextDay)
        click(nextDay)
        see(overdueValue, 1)
        choose("Ann Jansen", in = chosen)
        click(takeBack, row = "Dune")
        see(toast.message, "Dune returned by Ann Jansen")
        see(overdueValue, 0)
        see(overdue, hidden)
        see(availability, "2 of 2 available", row = 2)
    }

    example("dismissing the message") {
        click(nextDay)
        see(toast.message, "It is now day 21")
        click(toast, part = "dismiss")
        see(toast.message, hidden)
    }
}
