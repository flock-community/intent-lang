bundle("support.tickets") {
    purpose("Support tickets: what customers ask, how urgent it is, where it stands.")
    language(2)

    choice("Priority", Urgent, High, Normal, Low)
    choice("Status", Open, Pending, Solved)

    record("Ticket") {
        has("id", Int)
        has("subject", Text)
        has("customer", Text)
        has("priority", Priority)
        has("status", Status)
        has("assignee", Maybe(Text), nothing)  // nothing until somebody picks it up
    }

    record("Comment") {
        has("ticket", Int)  // the id of the ticket it belongs to
        has("author", Text)
        has("body", Text)
    }

    component("PriorityBadge", "Tinted per value: Urgent in danger, High in warning, Normal in neutral, Low in success.", as = badge)
    component("StatusBadge", "A colored dot before the text: Open in brand, Pending in warning, Solved in success.", as = badge)
}
