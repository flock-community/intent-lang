app(ChoresApi) {
    purpose("A household's shared chores: who is in turn, a checklist per chore, and a history of who did what when.")
    purpose("A chore is marked done only by the person it is assigned to. A done chore passes to the next person in its rotation.")
    language(2)

    profile(api)
    implements(home.choresApi)

    examplesStartAt("2026-09-24 09:00")

    behind(secure, std.http.secure)
    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-1111", "Ann")
            row("k-ben-2222", "Ben")
            row("k-cas-3333", "Cas")
            row("k-dee-4444", "Dee")
        }
    }

    state {
        stored(people, List(Person)) {
            columns(who, role)
            row("Ann", Parent)
            row("Ben", Member)
            row("Cas", Member)
        }
        stored(chores, List(Chore)) {
            columns(id, title, rotation, assignee, due, everyDays, items)
            row(1, "Dishes", listOf("Ann", "Ben", "Cas"), "Ann", date("2026-09-23"), 1, listOf())
            row(2, "Bathroom", listOf("Ben", "Cas"), "Ben", date("2026-09-26"), 7, listOf(recordOf(id = 1, label = "Sink"), recordOf(id = 2, label = "Mirror"), recordOf(id = 3, label = "Floor", done = true)))
            row(3, "Bins out", listOf("Ann", "Cas"), "Cas", date("2026-09-24"), 7, listOf())
            row(4, "Windows", listOf("Ann", "Ben", "Cas"), nothing, date("2026-09-30"), 30, listOf())
            row(5, "Hoover", listOf("Ben", "Ann"), "Ben", date("2026-09-20"), 3, listOf())
        }
        stored(completions, List(Completion)) {
            columns(id, chore, title, who, at)
            row(1, 3, "Bins out", "Ann", date("2026-09-17 08:00"))
            row(2, 1, "Dishes", "Cas", date("2026-09-22 20:00"))
        }
    }

    derive {
        let(nextChoreId, "the highest @id in @chores + 1, or 1 when there is none")
        let(nextCompletionId, "the highest @id in @completions + 1, or 1 when there is none")
    }

    access {
        roles(people)
        rule("any caller may call @me")
        rule("a @Member or a @Parent may call @listChores, @listHistory and @pickSomeone")
        rule("a @Member or a @Parent may call @markDone when that chore's @assignee is the @caller: 'Only the person this chore is assigned to can mark it done'")
        rule("a @Member or a @Parent may call @tickItem when that chore's @assignee is the @caller: 'Only the person this chore is assigned to can tick its checklist'")
        rule("a @Parent may call @addChore and @addItem")
        rule("a @Member or a @Parent may hear @choreDone")
        rule("a @Member or a @Parent may hear @choreChanged")
    }

    endpoint(me) {
        if("there is no person in @people whose @who is the @caller") {
            answer("404 'You are not in this household'")
        }
        answer("200 with that person")
    }

    endpoint(listChores) {
        answer("200 with @chores sorted by @due, earliest first, then by @id")
    }

    endpoint(listHistory) {
        answer("200 with @completions sorted by @at, newest first, then by @id, highest first")
    }

    endpoint(addChore) {
        if("@title, trimmed, is blank") {
            answer("400 'A chore needs a title'")
        }
        if("@rotation is empty") {
            answer("400 'A chore needs at least one person in its rotation'")
        }
        if("some name in @rotation is not the @who of a person in @people") {
            answer("400 'Everyone in the rotation must be in the household'")
        }
        step("add a @Chore to the end of @chores with @id = @nextChoreId, @title = @title, trimmed, @rotation = @rotation, @due = @due and @everyDays = @everyDays")
        step("publish @choreChanged with the new chore")
        answer("201 with the new chore")
    }

    endpoint(addItem) {
        if("that chore does not exist") {
            answer("404 'No such chore'")
        }
        step("add an @Item to the end of that chore's @items with @id = the highest @id in that chore's @items + 1, or 1 when there is none, @label = @label, trimmed")
        step("publish @choreChanged with that chore")
        answer("201 with that chore")
    }

    endpoint(tickItem) {
        if("that chore does not exist") {
            answer("404 'No such chore'")
        }
        if("there is no item in that chore's @items whose @id is @item") {
            answer("404 'No such checklist item'")
        }
        step("set that item's @done to false when that item's @done is true, otherwise true")
        step("publish @choreChanged with that chore")
        answer("200 with that chore")
    }

    endpoint(markDone) {
        if("that chore does not exist") {
            answer("404 'No such chore'")
        }
        if("there is an item in that chore's @items whose @done is false") {
            answer("409 'Tick every checklist item first'")
        }
        step("add a @Completion to the end of @completions with @id = @nextCompletionId, @chore = that chore's @id, @title = that chore's @title, @who = the @caller and @at = @now")
        step("set that chore's @assignee to the next in turn after the @caller in that chore's @rotation")
        step("set that chore's @due to that chore's @everyDays days after @today")
        step("set the @done of every item in that chore's @items to false")
        step("publish @choreDone with the new completion")
        step("publish @choreChanged with that chore")
        answer("200 with the new completion")
    }

    endpoint(pickSomeone) {
        if("that chore does not exist") {
            answer("404 'No such chore'")
        }
        if("there is a that chore's @assignee") {
            answer("409 'This chore is already assigned'")
        }
        step("set that chore's @assignee to a random one of that chore's @rotation")
        step("publish @choreChanged with that chore")
        answer("200 with that chore")
    }

    rules {
        rule("The next in turn after a person is the one after them in the chore's @rotation; after the last one it is the first one again. When the person is not in the @rotation, it is the first one.")
    }

    always {
        rule("a @Completion never changes")
        rule("a @Completion is never removed")
        rule("no two @completions have the same @id")
        rule("no two @chores have the same @id")
        rule("no @Completion has an @at after @now")
        rule("every @Chore's @assignee is nothing or one of the names in its @rotation")
        rule("every name in every @Chore's @rotation is the @who of a person in @people")
    }

    // --- reading ---
    example("the chores, earliest due first") {
        call(listChores, as("Ben"))
        see(listChores.status, 200)
        see(listChores.body, rows = 5)
        see(listChores.`body[1]`.title, "Hoover")
        see(listChores.`body[2]`.title, "Dishes")
        see(listChores.`body[3]`.title, "Bins out")
        see(listChores.`body[4]`.title, "Bathroom")
        see(listChores.`body[5]`.title, "Windows")
        see(listChores.`body[5]`.assignee, nothing)
    }

    example("the history, newest first") {
        call(listHistory, as("Cas"))
        see(listHistory.status, 200)
        see(listHistory.body, rows = 2)
        see(listHistory.`body[1]`.title, "Dishes")
        see(listHistory.`body[1]`.who, "Cas")
        see(listHistory.`body[2]`.title, "Bins out")
    }

    example("who am I") {
        call(me)
        see(me.status, 401)
        call(me, as("Ann"))
        see(me.status, 200)
        see(me.body.who, "Ann")
        see(me.body.role, Parent)
    }

    example("a key without a place in the household") {
        call(me, as("Dee"))
        see(me.status, 404)
        see(me.body.error, "You are not in this household")
        call(listChores, as("Dee"))
        see(listChores.status, 403)
        see(listChores.body.error, "Not allowed")
    }

    example("no key, or a wrong key") {
        call(listChores)
        see(listChores.status, 401)
        call(listChores, header(`x-api-key`, "wrong"))
        see(listChores.status, 401)
    }

    // --- marking done: only the assignee ---
    example("the assignee marks a chore done") {
        call(markDone, as("Ann"), id = 1)
        see(markDone.status, 200)
        see(markDone.body.id, 3)
        see(markDone.body.title, "Dishes")
        see(markDone.body.who, "Ann")
        see(markDone.body.at, date("2026-09-24 09:00"))
        see(choreDone.body.who, "Ann")
        call(listChores, as("Ann"))
        see(listChores.`body[3]`.title, "Dishes")
        see(listChores.`body[3]`.assignee, "Ben")
        see(listChores.`body[3]`.due, date("2026-09-25"))
        call(listHistory, as("Ann"))
        see(listHistory.body, rows = 3)
        see(listHistory.`body[1]`.title, "Dishes")
        see(listHistory.`body[1]`.who, "Ann")
    }

    example("someone else cannot mark it done") {
        call(markDone, as("Ben"), id = 1)
        see(markDone.status, 403)
        see(markDone.body.error, "Only the person this chore is assigned to can mark it done")
        see(choreDone, absent)
        see(`audit[1]`.decision, "refused")
        see(`audit[1]`.caller, "Ben")
        call(listHistory, as("Ben"))
        see(listHistory.body, rows = 2)
    }

    example("a parent cannot mark someone else's chore done either") {
        call(markDone, as("Ann"), id = 5)
        see(markDone.status, 403)
        see(markDone.body.error, "Only the person this chore is assigned to can mark it done")
    }

    example("an unassigned chore cannot be marked done") {
        call(markDone, as("Ann"), id = 4)
        see(markDone.status, 403)
        see(markDone.body.error, "Only the person this chore is assigned to can mark it done")
    }

    example("a chore that is not there") {
        call(markDone, as("Ann"), id = 99)
        see(markDone.status, 404)
        see(markDone.body.error, "No such chore")
    }

    example("the turn wraps around to the first in the rotation") {
        call(markDone, as("Cas"), id = 3)
        see(markDone.status, 200)
        call(listChores, as("Cas"))
        see(listChores.`body[5]`.title, "Bins out")
        see(listChores.`body[5]`.assignee, "Ann")
        see(listChores.`body[5]`.due, date("2026-10-01"))
        call(markDone, as("Ann"), id = 3)
        see(markDone.status, 200)
        call(listChores, as("Cas"))
        see(listChores.`body[5]`.title, "Bins out")
        see(listChores.`body[5]`.assignee, "Cas")
    }

    example("the next day, the next person") {
        call(markDone, as("Ann"), id = 1)
        wait(1d)
        call(markDone, as("Ben"), id = 1)
        see(markDone.status, 200)
        see(markDone.body.at, date("2026-09-25 09:00"))
        call(listChores, as("Ben"))
        see(listChores.`body[3]`.title, "Dishes")
        see(listChores.`body[3]`.assignee, "Cas")
        see(listChores.`body[3]`.due, date("2026-09-26"))
    }

    // --- the checklist ---
    example("every checklist item is ticked before the chore is done") {
        call(markDone, as("Ben"), id = 2)
        see(markDone.status, 409)
        see(markDone.body.error, "Tick every checklist item first")
        call(tickItem, as("Ben"), id = 2, item = 1)
        see(tickItem.status, 200)
        see(tickItem.body.`items[1]`.done, true)
        call(tickItem, as("Ben"), id = 2, item = 2)
        call(markDone, as("Ben"), id = 2)
        see(markDone.status, 200)
        call(listChores, as("Ben"))
        see(listChores.`body[5]`.title, "Bathroom")
        see(listChores.`body[5]`.assignee, "Cas")
        see(listChores.`body[5]`.`items[1]`.done, false)
        see(listChores.`body[5]`.`items[3]`.done, false)
    }

    example("ticking a ticked item unticks it") {
        call(tickItem, as("Ben"), id = 2, item = 3)
        see(tickItem.status, 200)
        see(tickItem.body.`items[3]`.done, false)
    }

    example("only the assignee ticks the checklist") {
        call(tickItem, as("Cas"), id = 2, item = 1)
        see(tickItem.status, 403)
        see(tickItem.body.error, "Only the person this chore is assigned to can tick its checklist")
    }

    example("an item that is not there") {
        call(tickItem, as("Ben"), id = 2, item = 9)
        see(tickItem.status, 404)
        see(tickItem.body.error, "No such checklist item")
        call(tickItem, as("Ben"), id = 99, item = 1)
        see(tickItem.status, 404)
        see(tickItem.body.error, "No such chore")
    }

    // --- a random pick ---
    example("a random pick for an unassigned chore") {
        steerRandom(pick, 2)
        call(pickSomeone, as("Cas"), id = 4)
        see(pickSomeone.status, 200)
        see(pickSomeone.body.assignee, "Ben")
        see(choreChanged.body.assignee, "Ben")
        call(pickSomeone, as("Cas"), id = 4)
        see(pickSomeone.status, 409)
        see(pickSomeone.body.error, "This chore is already assigned")
    }

    example("no random pick for a chore that is not there") {
        call(pickSomeone, as("Ben"), id = 99)
        see(pickSomeone.status, 404)
        see(pickSomeone.body.error, "No such chore")
    }

    // --- a parent adds chores ---
    example("a parent adds a chore with a checklist") {
        call(addChore, as("Ann"), title = "  Garden  ", rotation = listOf("Ben", "Cas"), due = date("2026-09-27"), everyDays = 14)
        see(addChore.status, 201)
        see(addChore.body.id, 6)
        see(addChore.body.title, "Garden")
        see(addChore.body.assignee, nothing)
        call(addItem, as("Ann"), id = 6, label = "Mow")
        see(addItem.status, 201)
        see(addItem.body.`items[1]`.label, "Mow")
        see(addItem.body.`items[1]`.done, false)
    }

    example("a chore needs a household rotation") {
        call(addChore, as("Ann"), title = "Garden", rotation = listOf(), due = date("2026-09-27"), everyDays = 14)
        see(addChore.status, 400)
        see(addChore.body.error, "A chore needs at least one person in its rotation")
        call(addChore, as("Ann"), title = "Garden", rotation = listOf("Ben", "Zed"), due = date("2026-09-27"), everyDays = 14)
        see(addChore.status, 400)
        see(addChore.body.error, "Everyone in the rotation must be in the household")
        call(addChore, as("Ann"), title = "   ", rotation = listOf("Ben"), due = date("2026-09-27"), everyDays = 14)
        see(addChore.status, 400)
        see(addChore.body.error, "A chore needs a title")
    }

    example("only a parent adds chores") {
        call(addChore, as("Ben"), title = "Garden", rotation = listOf("Ben"), due = date("2026-09-27"), everyDays = 14)
        see(addChore.status, 403)
        see(addChore.body.error, "Not allowed")
        call(addItem, as("Ben"), id = 1, label = "Rinse")
        see(addItem.status, 403)
        call(addItem, as("Ann"), id = 99, label = "Rinse")
        see(addItem.status, 404)
        see(addItem.body.error, "No such chore")
    }

    example("the history survives a restart") {
        call(markDone, as("Ann"), id = 1)
        restart
        call(listHistory, as("Ann"))
        see(listHistory.body, rows = 3)
        call(markDone, as("Ben"), id = 1)
        see(markDone.body.id, 4)
    }
}
