app("Crm") {
    purpose("A small CRM: keep track of customers and the deals in progress.")
    language(2)
    import(ui.admin)
    import(std.list)
    import(std.feedback)
    import(std.text)

    component("StageBadge", "Tinted per value: Lead in info, Proposal in warning, Won in success, Lost in neutral.", as = badge)

    choice("Page", Contacts, Deals)
    choice("Stage", Lead, Proposal, Won, Lost)
    choice("StageFilter",
        AllStages("All"),
        OnlyLead("Lead"),
        OnlyProposal("Proposal"),
        OnlyWon("Won"),
        OnlyLost("Lost")
    )

    record("Contact") {
        has("id", Int)
        has("name", Text)
        has("company", Text)
        has("email", Text)
    }

    record("Deal") {
        has("id", Int)
        has("title", Text)
        has("contact", Text)  // the name of the contact
        has("value", Decimal)
        has("stage", Stage)
    }

    state {
        has("page", Page, Contacts)
        has("contacts", List(Contact)) {
            columns(id, name, company, email)
            row(1, "Ada Visser", "Northwind", "ada@northwind.nl")
            row(2, "Bram de Jong", "Acme", "bram@acme.com")
            row(3, "Carla Smit", "Globex", "carla@globex.io")
            row(4, "Daan Mulder", "Initech", "daan@initech.nl")
            row(5, "Eva Jansen", "Acme", "eva@acme.com")
            row(6, "Femke Bos", "Umbrella", "femke@umbrella.org")
            row(7, "Gijs Kok", "Northwind", "gijs@northwind.nl")
        }
        has("deals", List(Deal)) {
            columns(id, title, contact, value, stage)
            row(1, "Website redesign", "Ada Visser", 12000, Proposal)
            row(2, "Support contract", "Bram de Jong", 4800, Won)
            row(3, "Data migration", "Carla Smit", 7500, Lead)
            row(4, "Training days", "Eva Jansen", 2400, Lost)
            row(5, "Mobile app", "Daan Mulder", 18000, Lead)
            row(6, "Security audit", "Gijs Kok", 6000, Proposal)
            row(7, "License renewal", "Bram de Jong", 3000, Won)
            row(8, "Analytics setup", "Femke Bos", 5200, Lead)
            row(9, "Cloud hosting", "Ada Visser", 9600, Won)
        }
        has("search", Text, "")
        has("stageFilter", StageFilter, AllStages)
        has("showNew", Bool, false)
        has("newName", Text, "")
        has("newCompany", Text, "")
        has("newEmail", Text, "")
    }

    derive {
        let("foundContacts", "the @contacts whose @name or @company contains @search (trimmed, ignoring case), sorted by @name from A to Z")
        let("filteredDeals", "the @deals whose @stage fits @stageFilter (@AllStages fits every @stage), highest @value first, and for equal values the lowest @id first")
        let("pipelineValue", "the sum of @value over the @deals in @stage @Lead or @Proposal")
        let("wonValue", "the sum of @value over the @Won @deals")
        let("winRate", "the number of @Won @deals × 100 divided by the number of @Won and @Lost @deals together, rounded down; 0 when there are none")
        let("emailValid", "@newEmail, trimmed, is a valid @Email")
    }

    screen {
        section("sidebar", as = sidebar) {
            heading("Pipeline", as = title)
            select("page", as = nav)
            section("account", as = footer) {
                text("userInitials", "JW", as = avatar)
                text("userName", "Jo de Wit", as = caption)
            }
        }
        section("content", as = main) {
            section("header", as = header) {
                text("pageTitle", is = "the label of @page", as = title)
                button("newContact", "New contact", as = primary) {
                    visibleWhen("@page is @Contacts")
                }
            }
            section("stats", as = grid) {
                section("pipelineStat", as = StatCard) {
                    text("pipelineLabel", "Pipeline")
                    text("pipelineAmount", is = "@pipelineValue as money")
                }
                section("wonStat", as = StatCard) {
                    text("wonLabel", "Won")
                    text("wonAmount", is = "@wonValue as money")
                }
                section("rateStat", as = StatCard) {
                    text("rateLabel", "Win rate")
                    text("rateValue", "{winRate}%")
                }
            }
            section("contactsCard", as = card) {
                visibleWhen("@page is @Contacts")
                section("contactFilters", as = toolbar) {
                    field("search", "Search contacts", as = search)
                }
                list("shownContacts", of = Contact, is = "@contactPager.visible", as = table) {
                    text("name")
                    text("company")
                    text("email")
                    text("dealCount", is = "the number of @deals whose contact is this contact's @name")
                }
                section("noContacts", as = EmptyState) {
                    visibleWhen("shownContacts is empty")
                    text("noContactsTitle", "No contacts found")
                    text("noContactsHint", "Try another search.")
                }
                use("contactPager", Pager) {
                    set(items, foundContacts)
                    set(size, 4)
                }
            }
            section("dealsCard", as = card) {
                visibleWhen("@page is @Deals")
                section("dealFilters", as = toolbar) {
                    select("stageFilter", as = chips)
                }
                list("shownDeals", of = Deal, is = "@dealPager.visible", as = table) {
                    text("title")
                    text("contact")
                    text("value", is = "@value as money")
                    text("stage", as = StageBadge)
                    button("advance", "Advance", as = secondary) {
                        enabledWhen("the deal is in @stage @Lead or @Proposal")
                    }
                    button("lose", "Mark lost", as = ghost) {
                        enabledWhen("the deal is in @stage @Lead or @Proposal")
                    }
                }
                use("dealPager", Pager) {
                    set(items, filteredDeals)
                    set(size, 5)
                }
            }
        }
        section("newDialog", "New contact", as = dialog) {
            visibleWhen("@showNew")
            field("newName", "Name")
            field("newCompany", "Company")
            field("newEmail", "Email")
            text("emailProblem", "Enter a valid email address", as = caption) {
                visibleWhen("@newEmail is not blank and not @emailValid")
            }
            button("create", "Add contact", as = primary) {
                enabledWhen("@newName is not blank and @emailValid")
            }
            button("cancel", "Cancel", as = secondary)
        }
        use("toast", Toast)
    }

    on(type, search) {
        step("set @contactPager.page to 1")
    }

    on(choose, stageFilter) {
        step("set @dealPager.page to 1")
    }

    on(click, newContact) {
        step("set @showNew to true")
        step("clear @newName, @newCompany and @newEmail")
    }

    on(click, create) {
        step("add a @Contact to the end of @contacts with @id = the highest @id + 1, and @name, @company and @email = @newName, @newCompany and @newEmail, each trimmed")
        step("set @showNew to false")
        step("set @toast.message to 'Added <the new name>'")
        step("clear @search and set @contactPager.page to 1")
    }

    on(click, cancel) {
        step("set @showNew to false")
    }

    on(click, advance) {
        step("a @Lead deal moves to @Proposal; a @Proposal deal moves to @Won")
        step("set @toast.message to '<title> moved to <its new stage>'")
    }

    on(click, lose) {
        step("set the @stage of that deal to @Lost")
        step("set @toast.message to '<title> marked as lost'")
    }

    always {
        see(shownContacts, rows = atMost(4))
        see(shownDeals, rows = atMost(5))
    }

    example("contacts at a glance") {
        see(pageTitle, "Contacts")
        see(shownContacts, rows = 4)
        see(name, "Ada Visser", row = 1)
        see(company, "Acme", row = 2)
        see(dealCount, "2", row = 1)
        see(dealCount, "1", row = 3)
        see(contactPager.pageInfo, "Page 1 of 2")
        see(pipelineAmount, "48700.00")
        see(wonAmount, "17400.00")
        see(rateValue, "75%")
        see(dealsCard, hidden)
        snapshot("contacts")
    }

    example("searching and paging contacts") {
        type("acme", into = search)
        see(shownContacts, rows = 2)
        see(name, "Eva Jansen", row = 2)
        type("zzz", into = search)
        see(shownContacts, rows = 0)
        see(noContactsTitle, "No contacts found")
        see(noContactsHint, "Try another search.")
        snapshot("no contacts")
        type("", into = search)
        click(contactPager, part = "next")
        see(contactPager.pageInfo, "Page 2 of 2")
        see(shownContacts, rows = 3)
        see(name, "Gijs Kok", row = 3)
        type("a", into = search)
        see(contactPager.pageInfo, "Page 1 of 2")
    }

    example("deals by value") {
        choose(Deals, in = page)
        see(pageTitle, "Deals")
        see(newContact, hidden)
        see(shownDeals, rows = 5)
        see(title, "Mobile app", row = 1)
        see(value, "18000.00", row = 1)
        see(stage, "Lead", row = 1)
        see(contact, "Ada Visser", row = 2)
        see(dealPager.pageInfo, "Page 1 of 2")
        choose(OnlyLead, in = stageFilter)
        see(shownDeals, rows = 3)
        see(title, "Analytics setup", row = 3)
        see(dealPager.next, disabled)
        snapshot("deals")
    }

    example("moving a deal forward") {
        choose(Deals, in = page)
        click(advance, row = "Mobile app")
        see(stage, "Proposal", row = 1)
        see(toast.message, "Mobile app moved to Proposal")
        click(advance, row = 1)
        see(stage, "Won", row = 1)
        see(advance, disabled, row = 1)
        see(lose, disabled, row = 1)
        see(wonAmount, "35400.00")
        see(pipelineAmount, "30700.00")
        see(rateValue, "80%")
        click(toast, part = "dismiss")
        see(toast.message, hidden)
    }

    example("losing a deal") {
        choose(Deals, in = page)
        click(lose, row = "Website redesign")
        see(stage, "Lost", row = 2)
        see(toast.message, "Website redesign marked as lost")
        see(rateValue, "60%")
        see(pipelineAmount, "36700.00")
    }

    example("adding a contact") {
        click(newContact)
        see(newDialog, shown)
        see(create, disabled)
        type("Hanna Vos", into = newName)
        type("hanna@", into = newEmail)
        see(emailProblem, "Enter a valid email address")
        see(create, disabled)
        type(" hanna@vos.nl ", into = newEmail)
        see(emailProblem, hidden)
        see(create, enabled)
        type("Vos BV", into = newCompany)
        snapshot("new contact")
        click(create)
        see(newDialog, hidden)
        see(toast.message, "Added Hanna Vos")
        click(contactPager, part = "next")
        see(name, "Hanna Vos", row = 4)
        see(email, "hanna@vos.nl", row = 4)
        see(dealCount, "0", row = 4)
        click(newContact)
        see(newName, "")
        click(cancel)
        see(newDialog, hidden)
    }
}
