app("OurDesk") {
    purpose("The standard helpdesk from the registry, with our own title.")
    language(2)

    extends(support.helpdesk)

    override {
        text("pageTitle", is = "the text users see for @page: 'Our inbox', 'Reports' or 'Settings'", as = title)
    }

    dropExample("the inbox at a glance")

    example("our title") {
        see(pageTitle, "Our inbox")
    }
}
