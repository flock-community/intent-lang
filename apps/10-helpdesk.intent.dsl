app("Helpdesk") {
    purpose("A support desk for a small team: see what needs attention, triage tickets and answer customers.")
    language(2)
    design {
        look("A calm, modern SaaS admin. Light neutral page background; white surfaces with a thin neutral border and a subtle shadow; comfortable spacing; dark neutral headings and muted neutral secondary text; the brand color for primary actions and the active navigation item.")
        color(brand, indigo)
        color(neutral, slate)
        color(success, emerald)
        color(warning, amber)
        color(danger, rose)
        font(sans)
        radius(large)
        density(comfortable)
    }

    component("StatCard", "A small uppercase muted label above a large semibold number.", as = card)
    component("PriorityBadge", "Tinted per value: Urgent in danger, High in warning, Normal in neutral, Low in success.", as = badge)
    component("StatusBadge", "A colored dot before the text: Open in brand, Pending in warning, Solved in success.", as = badge)
    component("EmptyState", "A centered block: a large muted circle as an illustration, a semibold title and one line of muted text.")

    choice("Page", Inbox, Reports, Settings)
    choice("Priority", Urgent, High, Normal, Low)
    choice("Status", Open, Pending, Solved)
    choice("StatusFilter", AllTickets("All"), OnlyOpen("Open"), OnlyPending("Pending"), OnlySolved("Solved"))
    choice("Sort", Newest("Newest first"), Oldest("Oldest first"), ByPriority("Priority"))

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("customer", Text)
        has("priority", Priority)
        has("status", Status)
        has("assignee", Text)
    }

    record("Comment") {
        has("ticket", ref(Ticket))
        has("author", Text)
        has("body", Text)
    }

    record("Bar") {
        has("label", Text)
        has("count", Int)
        has("share", Int)
    }

    state {
        has("page", Page, Inbox)
        has("tickets", List(Ticket)) {
            columns(id, subject, customer, priority, status, assignee)
            row(1, "Cannot log in after reset", "Mara Jansen", Urgent, Open, "Sam")
            row(2, "Invoice shows wrong VAT", "Piet de Vries", High, Open, "Alex")
            row(3, "Feature request: dark mode", "Lena Smit", Low, Pending, "Sam")
            row(4, "App crashes on upload", "Joost Bakker", Urgent, Pending, "Alex")
            row(5, "Change billing address", "Eva Visser", Normal, Solved, "Sam")
            row(6, "Export to CSV is empty", "Tom Mulder", High, Open, "")
            row(7, "Password rules unclear", "Iris de Boer", Normal, Open, "Alex")
            row(8, "Refund for double charge", "Noah Peters", Urgent, Open, "")
        }
        has("comments", List(Comment)) {
            columns(ticket, author, body)
            row(1, "Mara Jansen", "I reset my password but the login page keeps rejecting it.")
            row(1, "Sam", "Thanks Mara, looking into it now.")
            row(4, "Joost Bakker", "It happens with every file larger than 10 MB.")
        }
        has("search", Text, "")
        has("statusFilter", StatusFilter, AllTickets)
        has("sort", Sort, Newest)
        has("pageNumber", Int, 1)
        has("selected", Maybe(Int), nothing)  // id of the ticket open in the drawer
        has("reply", Text, "")
        has("showNew", Bool, false)
        has("newSubject", Text, "")
        has("newCustomer", Text, "")
        has("newPriority", Priority, Normal)
        has("notifyCustomer", Bool, true)
        has("toast", Text, "")
        has("compactRows", Bool, false)
        has("signature", Text, "The Support Team")
    }

    derive {
        let("matching", "the @tickets whose @subject or @customer contains @search (trimmed, ignoring case), and whose @status fits @statusFilter (@AllTickets fits every @status)")
        let("sorted", "@matching in the order of @sort: @Newest is highest @id first; @Oldest is lowest @id first; @ByPriority is @Urgent, @High, @Normal, @Low, and within one @priority highest @id first")
        let("pageCount", "the number of @sorted @tickets divided by 5, rounded up, but at least 1")
        let("shown", "@sorted from position (@pageNumber - 1) × 5 + 1 on, at most 5 of them")
        let("urgentOpen", "the number of @Urgent @tickets that are not @Solved")
        let("current", "the ticket whose @id is @selected, or nothing when there is none")
        let("thread", "the @comments whose @ticket is @selected, in their order")
        let("byPriority", "one @Bar per @priority, in the order @Urgent, @High, @Normal, @Low: @label is the @priority's name, @count is the number of @tickets with that @priority that are not @Solved, and @share is @count × 100 divided by the largest @count of the four, rounded down (0 when all counts are 0)")
    }

    screen {
        section("sidebar", as = sidebar) {
            heading("Helpdesk", as = title)
            select("page", as = nav)
            section("account", as = footer) {
                text("userInitials", "ST", as = avatar)
                text("userName", "Sam Taylor", as = caption)
            }
        }
        section("content", as = main) {
            section("header", as = header) {
                text("pageTitle", is = "the text users see for @page: 'Inbox', 'Reports' or 'Settings'", as = title)
                field("search", "Search tickets", as = search) {
                    visibleWhen("@page is @Inbox")
                }
                button("newTicket", "New ticket", as = primary)
            }
            text("urgentAlert", "{urgentOpen} urgent tickets need attention", as = alert) {
                visibleWhen("@page is @Inbox and @urgentOpen is at least 3")
            }
            section("stats", as = grid) {
                visibleWhen("@page is @Inbox")
                look("four cards in one row on wide screens, two per row on small screens")
                section("openStat", as = StatCard) {
                    text("openLabel", "Open")
                    text("openValue", is = "the number of @Open @tickets")
                }
                section("pendingStat", as = StatCard) {
                    text("pendingLabel", "Pending")
                    text("pendingValue", is = "the number of @Pending @tickets")
                }
                section("solvedStat", as = StatCard) {
                    text("solvedLabel", "Solved")
                    text("solvedValue", is = "the number of @Solved @tickets")
                }
                section("unassignedStat", as = StatCard) {
                    text("unassignedLabel", "Unassigned")
                    text("unassignedValue", is = "the number of @tickets that are not @Solved and have no @assignee")
                }
            }
            section("inbox", as = card) {
                visibleWhen("@page is @Inbox")
                section("filters", as = toolbar) {
                    select("statusFilter", as = chips)
                    select("sort", "Sort by", as = dropdown)
                }
                list("shown", of = Ticket, as = table) {
                    look("columns: ticket, subject, customer, priority, status, assignee, and the action on the right; rows are tighter when compactRows is on")
                    text("ticketId", "#{id}")
                    text("subject")
                    text("customer")
                    text("priority", as = PriorityBadge)
                    text("status", as = StatusBadge)
                    text("assignee", is = "the @assignee, or 'Unassigned' when it is empty")
                    button("open", "View", as = link)
                }
                section("empty", as = EmptyState) {
                    visibleWhen("@shown is empty")
                    text("emptyTitle", "No tickets found")
                    text("emptyHint", "Try another search or filter.")
                }
                section("pager", as = footer) {
                    text("pageInfo", "Page {pageNumber} of {pageCount}")
                    button("previous", "Previous", as = secondary) {
                        enabledWhen("@pageNumber is above 1")
                    }
                    button("next", "Next", as = secondary) {
                        enabledWhen("@pageNumber is below @pageCount")
                    }
                }
            }
            section("reports", as = card) {
                visibleWhen("@page is @Reports")
                heading("Resolution")
                progress("solvedShare", "Solved", is = "the @share of @tickets that are @Solved, in percent, rounded down")
                text("solvedLine", "{number of @Solved @tickets} of {number of @tickets} tickets solved")
                heading("Open work by priority")
                list("byPriority", of = Bar, as = bars) {
                    look("a horizontal bar chart: label on the left, a bar whose length is the share, the count on the right")
                    text("label")
                    progress("share")
                    text("count")
                }
            }
            section("settings", as = form) {
                visibleWhen("@page is @Settings")
                checkbox("compactRows", "Compact table rows", as = toggle)
                field("signature", "Reply signature", as = textarea)
                text("preview", "Preview: {signature}", as = caption)
            }
        }
        section("detail", as = drawer) {
            visibleWhen("there is a @current")
            text("detailSubject", is = "the @subject of @current", as = title)
            text("detailMeta", "#{@id of @current} · {@customer of @current}", as = caption)
            text("detailPriority", is = "the @priority of @current", as = PriorityBadge)
            text("detailStatus", is = "the @status of @current", as = StatusBadge)
            list("thread", of = Comment, as = timeline) {
                text("author")
                text("body")
            }
            field("reply", "Reply", as = textarea)
            button("send", "Send reply", as = primary) {
                enabledWhen("@reply is not blank")
            }
            button("solve", "Mark as solved", as = secondary) {
                enabledWhen("@current is not @Solved")
            }
            button("close", "Close", as = ghost)
        }
        section("newDialog", "New ticket", as = dialog) {
            visibleWhen("@showNew")
            field("newSubject", "Subject")
            field("newCustomer", "Customer")
            select("newPriority", "Priority", as = segmented)
            checkbox("notifyCustomer", "Email the customer a confirmation", as = toggle)
            button("create", "Create ticket", as = primary) {
                enabledWhen("@newSubject is not blank and @newCustomer is not blank")
            }
            button("cancel", "Cancel", as = secondary)
        }
        text("toastMessage", is = "@toast", as = toast) {
            visibleWhen("@toast is not empty")
        }
        button("dismiss", "Dismiss", as = icon) {
            visibleWhen("@toast is not empty")
        }
    }

    on(type, search) {
        step("set @pageNumber to 1")
    }

    on(choose, statusFilter) {
        step("set @pageNumber to 1")
    }

    on(choose, sort) {
        step("set @pageNumber to 1")
    }

    on(choose, page) {
        step("set @selected to nothing")
    }

    on(click, previous) {
        step("decrease @pageNumber by 1")
    }

    on(click, next) {
        step("increase @pageNumber by 1")
    }

    on(click, open) {
        step("set @selected to the @id of that ticket")
        step("clear @reply")
    }

    on(click, close) {
        step("set @selected to nothing")
    }

    on(click, send) {
        if("there is no @selected") {
            stop
        }
        step("add a @Comment to the end of @comments with @ticket = @selected, @author = 'Sam' and @body = @reply trimmed")
        if("@current is @Open") {
            step("set its @status to @Pending")
        }
        step("clear @reply")
        step("set @toast to 'Reply sent'")
    }

    on(click, solve) {
        if("there is no @current") {
            stop
        }
        step("set the @status of @current to @Solved")
        step("set @toast to 'Ticket #<id of current> solved'")
    }

    on(click, newTicket) {
        step("set @showNew to true")
        step("clear @newSubject and @newCustomer; set @newPriority to @Normal and @notifyCustomer to true")
    }

    on(click, create) {
        step("add a @Ticket to the end of @tickets with @id = the highest @id + 1, @subject = @newSubject trimmed, @customer = @newCustomer trimmed, @priority = @newPriority, @status @Open and @assignee ''")
        step("set @showNew to false")
        step("set @toast to 'Ticket #<new id> created', followed by ' · customer notified' when @notifyCustomer")
        step("set @page to @Inbox, @search to '', @statusFilter to @AllTickets, @sort to @Newest and @pageNumber to 1")
    }

    on(click, cancel) {
        step("set @showNew to false")
    }

    on(click, dismiss) {
        step("clear @toast")
    }

    always {
        see(shown, rows = atMost(5))
    }

    example("the inbox at a glance") {
        snapshot("inbox")
        see(pageTitle, "Inbox")
        see(openValue, "5")
        see(pendingValue, "2")
        see(solvedValue, "1")
        see(unassignedValue, "2")
        see(urgentAlert, "3 urgent tickets need attention")
        see(shown, rows = 5)
        see(ticketId, "#8", row = 1)
        see(subject, "Refund for double charge", row = 1)
        see(customer, "Noah Peters", row = 1)
        see(assignee, "Unassigned", row = 1)
        see(priority, "Urgent", row = 1)
        see(status, "Pending", row = 5)
        see(pageInfo, "Page 1 of 2")
        see(previous, disabled)
        see(next, enabled)
        see(detail, hidden)
        see(newDialog, hidden)
        see(toastMessage, hidden)
        see(userName, "Sam Taylor")
    }

    example("paging") {
        click(next)
        see(pageInfo, "Page 2 of 2")
        see(shown, rows = 3)
        see(ticketId, "#3", row = 1)
        see(next, disabled)
        click(previous)
        see(ticketId, "#8", row = 1)
    }

    example("search and filters") {
        click(next)
        type("invoice", into = search)
        see(pageInfo, "Page 1 of 1")
        see(shown, rows = 1)
        see(subject, "Invoice shows wrong VAT", row = 1)
        type("zzz", into = search)
        see(shown, rows = 0)
        snapshot("nothing found")
        see(emptyTitle, "No tickets found")
        see(emptyHint, "Try another search or filter.")
        type("", into = search)
        see(empty, hidden)
        choose(OnlyPending, in = statusFilter)
        see(shown, rows = 2)
        see(ticketId, "#4", row = 1)
        see(ticketId, "#3", row = 2)
        choose(Oldest, in = sort)
        see(ticketId, "#3", row = 1)
    }

    example("sorting by priority") {
        choose(ByPriority, in = sort)
        see(ticketId, "#8", row = 1)
        see(ticketId, "#4", row = 2)
        see(ticketId, "#1", row = 3)
        see(ticketId, "#6", row = 4)
        see(ticketId, "#2", row = 5)
    }

    example("reading and replying") {
        click(open, row = "#4")
        see(detailSubject, "App crashes on upload")
        see(detailMeta, "#4 · Joost Bakker")
        see(detailPriority, "Urgent")
        see(thread, rows = 1)
        see(author, "Joost Bakker", row = 1)
        see(send, disabled)
        snapshot("ticket open")
        type("  We are on it. ", into = reply)
        click(send)
        see(thread, rows = 2)
        see(body, "We are on it.", row = 2)
        see(author, "Sam", row = 2)
        see(reply, "")
        see(toastMessage, "Reply sent")
        see(detailStatus, "Pending")
        snapshot("reply sent")
        click(open, row = "#7")
        see(thread, rows = 0)
        type("Checking the rules.", into = reply)
        click(send)
        see(detailStatus, "Pending")
        see(openValue, "4")
        see(pendingValue, "3")
        click(close)
        see(detail, hidden)
    }

    example("solving a ticket") {
        click(open, row = "#8")
        click(solve)
        see(detailStatus, "Solved")
        see(solve, disabled)
        see(toastMessage, "Ticket #8 solved")
        see(solvedValue, "2")
        see(urgentAlert, hidden)
        click(dismiss)
        see(toastMessage, hidden)
        see(dismiss, hidden)
    }

    example("creating a ticket") {
        click(next)
        click(newTicket)
        see(newDialog, shown)
        see(create, disabled)
        see(notifyCustomer, checked)
        type("Two-factor codes arrive late", into = newSubject)
        type("Sara Kok", into = newCustomer)
        choose(High, in = newPriority)
        snapshot("new ticket dialog")
        click(create)
        see(newDialog, hidden)
        see(toastMessage, "Ticket #9 created · customer notified")
        see(pageInfo, "Page 1 of 2")
        see(ticketId, "#9", row = 1)
        see(priority, "High", row = 1)
        see(openValue, "6")
        click(newTicket)
        see(newSubject, "")
        type("Typo on pricing page", into = newSubject)
        type("Bo Jacobs", into = newCustomer)
        toggle(notifyCustomer)
        click(create)
        see(toastMessage, "Ticket #10 created")
        click(newTicket)
        click(cancel)
        see(newDialog, hidden)
    }

    example("reports") {
        choose(Reports, in = page)
        see(pageTitle, "Reports")
        see(search, hidden)
        see(solvedShare, 12)
        see(solvedLine, "1 of 8 tickets solved")
        see(byPriority, rows = 4)
        see(label, "Urgent", row = 1, of = byPriority)
        see(count, "3", row = 1)
        see(share, 100, row = 1)
        see(share, 66, row = 2)
        see(count, "1", row = 3)
        see(share, 33, row = 4)
        snapshot("reports")
    }

    example("settings") {
        choose(Settings, in = page)
        see(pageTitle, "Settings")
        see(compactRows, unchecked)
        toggle(compactRows)
        see(compactRows, checked)
        type("Cheers, Sam", into = signature)
        see(preview, "Preview: Cheers, Sam")
        snapshot("settings")
        choose(Inbox, in = page)
        see(shown, rows = 5)
    }
}
