app("SupportDesk") {
    purpose("Our support desk: the standard helpdesk, tuned to how we triage.")
    language(2)
    extends(support.helpdesk)

    override {
        text("pageTitle", is = "the text users see for @page: 'Queue', 'Reports' or 'Settings'", as = title)
    }

    override {
        has("sort", Sort, ByPriority)  // we triage by priority first
    }

    addTo(header, after = pageTitle) {
        text("slaNote", "Urgent tickets are answered within the hour.", as = caption) {
            visibleWhen("@page is @Inbox")
        }
    }

    dropExample("the inbox at a glance")
    dropExample("paging")  // pages follow priority order now
    dropExample("reading and replying")  // ticket #7 moved to page 2

    example("triage by priority") {
        see(pageTitle, "Queue")
        see(slaNote, "Urgent tickets are answered within the hour.")
        see(sort, ByPriority)
        see(ticketId, "#8", row = 1)
        see(ticketId, "#4", row = 2)
        see(ticketId, "#1", row = 3)
        snapshot("queue")
    }

    example("paging in priority order") {
        click(part = "pager.next")
        see(pager.pageInfo, "Page 2 of 2")
        see(ticketId, "#7", row = 1)
        see(ticketId, "#5", row = 2)
        see(ticketId, "#3", row = 3)
    }

    example("replying to an urgent ticket") {
        click(part = "open", row = "#4")
        see(detailSubject, "App crashes on upload")
        type("We are on it.", part = "reply")
        click(part = "send")
        see(thread, rows = 2)
        see(toast.message, "Reply sent")
    }
}
