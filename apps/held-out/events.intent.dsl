app("CommunityWorkshops") {
    purpose("Upcoming community workshops: people see what is on, sign up, and cancel.")
    purpose("Each event has a fixed capacity; when it is full, new sign-ups join a waiting list.")
    purpose("When a confirmed person cancels, the first person waiting for that event gets the place.")
    purpose("The organiser sees, per event, who is signed up and who is waiting.")
    language(2)

    import(ui.admin)
    import(std.list)
    import(std.feedback)

    choice("SignupStatus", Confirmed, Waiting)
    choice("EventFilter", All("All"), Open("With places left"))

    record("Workshop") {
        has("title", Text)  // unique; sign-ups refer to it
        has("date", Text)  // shown as written, e.g. "12 Oct"
        has("location", Text)
        has("capacity", Int)
    }

    record("Signup") {
        has("workshop", Text)  // the title of the workshop
        has("name", Text)
        has("email", Text)
        has("status", SignupStatus)
    }

    state {
        has("events", List(Workshop)) {
            columns(title, date, location, capacity)
            row("Bread Baking Basics", "12 Oct", "Community Kitchen", 3)
            row("Bike Repair", "14 Oct", "Old Fire Station", 2)
            row("Intro to Pottery", "18 Oct", "Clay Studio", 6)
            row("Beekeeping for Beginners", "20 Oct", "Allotment Gardens", 4)
            row("Knitting Circle", "25 Oct", "Library Hall", 8)
            row("Composting at Home", "2 Nov", "Allotment Gardens", 5)
            row("Seed Swap", "8 Nov", "Library Hall", 10)
            row("Watercolour Sketching", "15 Nov", "Clay Studio", 6)
            row("Repair Café", "22 Nov", "Old Fire Station", 4)
        }
        has("signups", List(Signup)) {
            columns(workshop, name, email, status)
            row("Bread Baking Basics", "Mia de Vries", "mia@example.org", Confirmed)
            row("Bread Baking Basics", "Tom Bakker", "tom@example.org", Confirmed)
            row("Bike Repair", "Sara Jansen", "sara@example.org", Confirmed)
            row("Bike Repair", "Noah Visser", "noah@example.org", Confirmed)
            row("Bike Repair", "Eva Smit", "eva@example.org", Waiting)
            row("Bike Repair", "Liam Mulder", "liam@example.org", Waiting)
            row("Beekeeping for Beginners", "Julia Bos", "julia@example.org", Confirmed)
            row("Beekeeping for Beginners", "Daan Meijer", "daan@example.org", Confirmed)
            row("Beekeeping for Beginners", "Emma de Boer", "emma@example.org", Confirmed)
            row("Repair Café", "Lucas Dekker", "lucas@example.org", Confirmed)
        }
        has("filter", EventFilter, All)
        has("chosenEvent", Text, "Bread Baking Basics")  // the event the forms and the organiser view are about
        has("name", Text, "")
        has("email", Text, "")
        has("cancelEmail", Text, "")
    }

    derive {
        let("openEvents", "the @events that have fewer @Confirmed @signups than their @capacity, in list order")
        let("shownEvents", "all @events when @filter is @All; @openEvents when @filter is @Open")
        let("chosen", "the workshop in @events whose @title is @chosenEvent")
        let("attendees", "the @Confirmed @signups whose workshop is @chosenEvent, in list order")
        let("waitingList", "the @Waiting @signups whose workshop is @chosenEvent, in list order")
        let("placesLeft", "the @capacity of @chosen minus the number of @attendees, but at least 0, or 0 when there is none")
        let("emailIsValid", "@email, trimmed, contains exactly one '@', has at least one character before the '@', and has a '.' with at least one character on each side of it after the '@'")
    }

    screen {
        section("top", as = header) {
            heading("Community workshops")
            text("subtitle", "Upcoming events, sign-ups and waiting lists") {
                look("Muted secondary text under the title.")
            }
        }

        section("content", as = main) {
            section("eventsCard", as = card) {
                section("eventsBar", as = toolbar) {
                    heading("Upcoming events")
                    select("filter", as = segmented)
                }
                list("eventList", of = Workshop, is = "@pager.visible", as = table) {
                    visibleWhen("@shownEvents is not empty")
                    look("A header row: Event, Date, Location, Places, and an empty header over the Manage column. The row whose title is chosenEvent has a light brand tint.")
                    text("title")
                    text("date")
                    text("location")
                    text("places", is = "'Full' when this workshop has no places left; '1 place left' when it has exactly 1; otherwise '{n} places left' where n is its @capacity minus its number of @Confirmed @signups", as = badge) {
                        look("Tinted success when places are left and danger when the event is full.")
                    }
                    button("pick", "Manage", as = link)
                }
                section("noEvents", as = EmptyState) {
                    visibleWhen("@shownEvents is empty")
                    text("noEventsTitle", "No events with places left")
                    text("noEventsHint", "Every upcoming workshop is full. Switch to All to see them.")
                }
                section("pagerBar") {
                    visibleWhen("@shownEvents is not empty")
                    use("pager", Pager) {
                        set(items, shownEvents)
                        set(size, 4)
                    }
                }
            }

            section("chosenHeader", as = header) {
                text("chosenTitle", "{chosenEvent}", as = title)
                text("chosenWhen", is = "'{@date of @chosen, or '\" when there is none} · {@location of @chosen, or \"\" when there is none}\"", as = caption)
            }

            section("stats", as = grid) {
                section("confirmedStat", as = StatCard) {
                    text("confirmedLabel", "Signed up")
                    text("confirmedValue", "{the number of @attendees} of {@capacity of @chosen, or 0 when there is none}")
                }
                section("placesStat", as = StatCard) {
                    text("placesLabel", "Places left")
                    text("placesValue", "{placesLeft}")
                }
                section("waitingStat", as = StatCard) {
                    text("waitingLabel", "Waiting")
                    text("waitingValue", "{the number of @waitingList}")
                }
            }

            section("forms", as = grid) {
                section("signUpCard", as = card) {
                    section("signUpForm", as = form) {
                        select("chosenEvent", "Event", from = events.title)
                        field("name", "Name")
                        field("email", "Email")
                        button("signUp", is = "'Join the waiting list' when @chosen has no places left; otherwise 'Sign up'", as = primary)
                    }
                }
                section("cancelCard", as = card) {
                    section("cancelForm", as = form) {
                        text("cancelHint", "Cancel a sign-up for {chosenEvent} by email address.", as = caption)
                        field("cancelEmail", "Email")
                        button("cancel", "Cancel sign-up", as = danger) {
                            enabledWhen("@cancelEmail is not blank")
                        }
                    }
                }
            }

            section("peopleGrid", as = grid) {
                section("attendeesCard", as = card) {
                    heading("Signed up")
                    list("attendeeList", of = Signup, is = "@attendees", as = table) {
                        look("A header row: Name, Email.")
                        text("attendeeName", is = "@name")
                        text("attendeeEmail", is = "@email", as = caption)
                    }
                    section("noAttendees", as = EmptyState) {
                        visibleWhen("@attendees is empty")
                        text("noAttendeesTitle", "Nobody yet")
                        text("noAttendeesHint", "Sign-ups for this event appear here.")
                    }
                }
                section("waitingCard", as = card) {
                    heading("Waiting list")
                    list("waitingRows", of = Signup, is = "@waitingList", as = table) {
                        look("A header row: Name, Email.")
                        text("waitingName", is = "@name")
                        text("waitingEmail", is = "@email", as = caption)
                    }
                    section("noWaiting", as = EmptyState) {
                        visibleWhen("@waitingList is empty")
                        text("noWaitingTitle", "Nobody waiting")
                        text("noWaitingHint", "When the event is full, new sign-ups queue here in order.")
                    }
                }
            }
        }

        use("toast", Toast)
    }

    on(choose, filter) {
        step("set @pager.page to 1")
        step("set @toast.message to 'Showing all events.' when @filter is @All; 'Showing events with places left.' when @filter is @Open")
    }

    on(choose, chosenEvent) {
        step("clear @cancelEmail")
        step("set @toast.message to 'Managing {chosenEvent}.'")
    }

    on(click, pick) {
        step("set @chosenEvent to the @title of that workshop")
        step("clear @cancelEmail")
        step("set @toast.message to 'Managing {chosenEvent}.'")
    }

    on(click, signUp) {
        if("@name is blank") {
            step("set @toast.message to 'Please enter a name.'")
            stop
        }
        if("@emailIsValid is false") {
            step("set @toast.message to 'Please enter a valid email address.'")
            stop
        }
        if("a signup for @chosenEvent already has the @email (both trimmed, compared ignoring upper and lower case)") {
            step("set @toast.message to '{@email, trimmed} is already on the list for {chosenEvent}.'")
            stop
        }
        if("@placesLeft is above 0") {
            step("add a @Signup with workshop @chosenEvent, @name trimmed, @email trimmed and @status @Confirmed to @signups, and set @toast.message to '{@name, trimmed} is signed up for {chosenEvent}.'")
        }
        else {
            step("add a @Signup with workshop @chosenEvent, @name trimmed, @email trimmed and @status @Waiting to @signups, and set @toast.message to '{chosenEvent} is full. {@name, trimmed} is number {n} on the waiting list.' where n is the number of @waitingList after adding")
        }
        step("clear @name and @email")
        if("@pager.page is above @pager.pageCount") {
            step("set @pager.page to @pager.pageCount")
        }
    }

    on(click, cancel) {
        step("find the signup for @chosenEvent whose @email equals @cancelEmail, both trimmed, compared ignoring upper and lower case")
        if("there is none") {
            step("set @toast.message to 'No sign-up for {@cancelEmail, trimmed} on {chosenEvent}.'")
            stop
        }
        step("remove that signup from @signups")
        if("it was @Confirmed and @waitingList is not empty") {
            step("set the @status of the first signup in @waitingList to @Confirmed and set @toast.message to 'Cancelled {a}. {b} moved up from the waiting list.' where a is the @name of the removed signup and b the @name of the promoted one")
        }
        else {
            step("set @toast.message to \"Cancelled {a}'s sign-up for {chosenEvent}.\" where a is the @name of the removed signup")
        }
        step("clear @cancelEmail")
    }

    rules {
        rule("For every event, the number of @Confirmed @signups never exceeds its @capacity.")
        rule("Nobody is @Waiting for an event while that event has places left: a freed place always goes to the first @Waiting signup for that event.")
        rule("One @email (ignoring upper and lower case) appears at most once per workshop in @signups.")
        rule("The waiting list keeps sign-up order; a promoted person keeps their position relative to the other @attendees.")
        rule("Every click on signUp, cancel or pick and every choice of @filter or @chosenEvent sets @toast.message.")
    }

    always {
        see(eventList, rows = atMost(4))
        see(attendeeList, rows = atMost(10))
    }

    example("the first page of events") {
        see(eventList, rows = 4)
        see(title, "Bread Baking Basics", row = 1)
        see(date, "12 Oct", row = 1)
        see(location, "Community Kitchen", row = 1)
        see(places, "1 place left", row = 1)
        see(places, "Full", row = 2)
        see(places, "6 places left", row = 3)
        see(pager.pageInfo, "Page 1 of 3")
        see(pager.previous, disabled)
        see(chosenTitle, "Bread Baking Basics")
        see(chosenWhen, "12 Oct · Community Kitchen")
        see(confirmedValue, "2 of 3")
        see(placesValue, "1")
        see(waitingValue, "0")
        see(attendeeList, rows = 2)
        see(attendeeName, "Mia de Vries", row = 1, of = attendeeList)
        see(attendeeEmail, "mia@example.org", row = 1, of = attendeeList)
        see(noWaiting, shown)
        see(cancelHint, "Cancel a sign-up for Bread Baking Basics by email address.")
        see(toast.message, hidden)
        snapshot("events overview")
    }

    example("paging through the events") {
        click(pager, part = "next")
        see(title, "Knitting Circle", row = 1)
        see(pager.pageInfo, "Page 2 of 3")
        click(pager, part = "next")
        see(eventList, rows = 1)
        see(title, "Repair Café", row = 1)
        see(pager.next, disabled)
        click(pager, part = "previous")
        see(pager.pageInfo, "Page 2 of 3")
    }

    example("signing up takes a place") {
        type("Ann Smith", into = name)
        type("ann@example.org", into = email)
        see(signUp, "Sign up")
        click(signUp)
        see(toast.message, "Ann Smith is signed up for Bread Baking Basics.")
        see(places, "Full", row = 1)
        see(confirmedValue, "3 of 3")
        see(placesValue, "0")
        see(attendeeList, rows = 3)
        see(attendeeName, "Ann Smith", row = 3, of = attendeeList)
        see(name, "")
        see(email, "")
        see(signUp, "Join the waiting list")
        snapshot("signed up with toast")
    }

    example("a full event puts new sign-ups on the waiting list") {
        type("Ann Smith", into = name)
        type("ann@example.org", into = email)
        click(signUp)
        type("Ben Kok", into = name)
        type("ben@example.org", into = email)
        click(signUp)
        see(toast.message, "Bread Baking Basics is full. Ben Kok is number 1 on the waiting list.")
        see(attendeeList, rows = 3)
        see(waitingRows, rows = 1)
        see(waitingName, "Ben Kok", row = 1, of = waitingRows)
        see(waitingEmail, "ben@example.org", row = 1, of = waitingRows)
        see(waitingValue, "1")
        see(noWaiting, hidden)
        click(toast, part = "dismiss")
        see(toast.message, hidden)
        snapshot("full event with waiting list")
    }

    example("cancelling gives the place to the first person waiting") {
        click(pick, row = "Bike Repair")
        see(chosenTitle, "Bike Repair")
        see(toast.message, "Managing Bike Repair.")
        see(waitingRows, rows = 2)
        type("sara@example.org", into = cancelEmail)
        click(cancel)
        see(toast.message, "Cancelled Sara Jansen. Eva Smit moved up from the waiting list.")
        see(attendeeList, rows = 2)
        see(attendeeName, "Noah Visser", row = 1, of = attendeeList)
        see(attendeeName, "Eva Smit", row = 2, of = attendeeList)
        see(waitingRows, rows = 1)
        see(waitingName, "Liam Mulder", row = 1, of = waitingRows)
        see(confirmedValue, "2 of 2")
        see(places, "Full", row = 2)
        see(cancelEmail, "")
    }

    example("cancelling from the waiting list promotes nobody") {
        choose("Bike Repair", in = chosenEvent)
        type("liam@example.org", into = cancelEmail)
        click(cancel)
        see(toast.message, "Cancelled Liam Mulder's sign-up for Bike Repair.")
        see(attendeeList, rows = 2)
        see(waitingRows, rows = 1)
        see(waitingName, "Eva Smit", row = 1, of = waitingRows)
    }

    example("cancelling a confirmed place when nobody waits frees it") {
        type("tom@example.org", into = cancelEmail)
        click(cancel)
        see(toast.message, "Cancelled Tom Bakker's sign-up for Bread Baking Basics.")
        see(attendeeList, rows = 1)
        see(places, "2 places left", row = 1)
        see(placesValue, "2")
    }

    example("cancelling an unknown email changes nothing") {
        type("nobody@example.org", into = cancelEmail)
        click(cancel)
        see(toast.message, "No sign-up for nobody@example.org on Bread Baking Basics.")
        see(attendeeList, rows = 2)
    }

    example("the cancel button needs an email") {
        see(cancel, disabled)
        type("   ", into = cancelEmail)
        see(cancel, disabled)
        type("tom@example.org", into = cancelEmail)
        see(cancel, enabled)
    }

    example("an invalid email is refused") {
        type("Ann Smith", into = name)
        type("ann.example.org", into = email)
        click(signUp)
        see(toast.message, "Please enter a valid email address.")
        see(attendeeList, rows = 2)
        see(name, "Ann Smith")
        see(email, "ann.example.org")
        type("ann@example", into = email)
        click(signUp)
        see(toast.message, "Please enter a valid email address.")
        see(attendeeList, rows = 2)
        snapshot("invalid email")
    }

    example("a blank name is refused") {
        type("ann@example.org", into = email)
        click(signUp)
        see(toast.message, "Please enter a name.")
        see(attendeeList, rows = 2)
    }

    example("the same email cannot sign up twice for one event") {
        type("Mia again", into = name)
        type("mia@example.org", into = email)
        click(signUp)
        see(toast.message, "mia@example.org is already on the list for Bread Baking Basics.")
        see(attendeeList, rows = 2)
    }

    example("filtering to events with places left") {
        choose(Open, in = filter)
        see(toast.message, "Showing events with places left.")
        see(title, "Bread Baking Basics", row = 1)
        see(title, "Intro to Pottery", row = 2)
        see(pager.pageInfo, "Page 1 of 2")
        click(pager, part = "next")
        see(eventList, rows = 4)
        see(title, "Repair Café", row = 4)
        choose(All, in = filter)
        see(pager.pageInfo, "Page 1 of 3")
        see(title, "Bike Repair", row = 2)
        snapshot("filtered to places left")
    }

    example("an event that fills up leaves the filtered list") {
        type("Ann Smith", into = name)
        type("ann@example.org", into = email)
        click(signUp)
        choose(Open, in = filter)
        see(title, "Intro to Pottery", row = 1)
        see(pager.pageInfo, "Page 1 of 2")
    }

    example("filter changes go back to the first page") {
        click(pager, part = "next")
        click(pager, part = "next")
        choose(Open, in = filter)
        see(pager.pageInfo, "Page 1 of 2")
        see(title, "Bread Baking Basics", row = 1)
    }

    example("email case does not matter") {
        type("Mia again", into = name)
        type("MIA@example.org", into = email)
        click(signUp)
        see(toast.message, "MIA@example.org is already on the list for Bread Baking Basics.")
        see(attendeeList, rows = 2)
        type("TOM@example.org", into = cancelEmail)
        click(cancel)
        see(toast.message, "Cancelled Tom Bakker's sign-up for Bread Baking Basics.")
        see(attendeeList, rows = 1)
    }

    example("the page never goes past the last page") {
        choose(Open, in = filter)
        click(pager, part = "next")
        see(pager.pageInfo, "Page 2 of 2")
        type("Ann Smith", into = name)
        type("ann@example.org", into = email)
        click(signUp)
        choose("Beekeeping for Beginners", in = chosenEvent)
        type("Ben Kok", into = name)
        type("ben@example.org", into = email)
        click(signUp)
        choose("Repair Café", in = chosenEvent)
        type("Repair Guest 1", into = name)
        type("repair1@example.org", into = email)
        click(signUp)
        type("Repair Guest 2", into = name)
        type("repair2@example.org", into = email)
        click(signUp)
        type("Repair Guest 3", into = name)
        type("repair3@example.org", into = email)
        click(signUp)
        see(pager.pageInfo, "Page 2 of 2")
        see(eventList, rows = 1)
        see(title, "Watercolour Sketching", row = 1)
        choose("Composting at Home", in = chosenEvent)
        type("Compost Guest 1", into = name)
        type("compost1@example.org", into = email)
        click(signUp)
        type("Compost Guest 2", into = name)
        type("compost2@example.org", into = email)
        click(signUp)
        type("Compost Guest 3", into = name)
        type("compost3@example.org", into = email)
        click(signUp)
        type("Compost Guest 4", into = name)
        type("compost4@example.org", into = email)
        click(signUp)
        type("Compost Guest 5", into = name)
        type("compost5@example.org", into = email)
        click(signUp)
        see(pager.pageInfo, "Page 1 of 1")
        see(eventList, rows = 4)
        see(title, "Intro to Pottery", row = 1)
        see(title, "Watercolour Sketching", row = 4)
    }
}
