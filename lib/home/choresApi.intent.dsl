contract(home.choresApi) {
    language(3)

    choice(Role, Member, Parent)

    refined(Title, Text, minLength = 1, maxLength = 60)
    refined(Days, Int, min = 1, max = 365)

    record(Person) {
        has(who, Text)  // a person in the household, as the key layer names them
        has(role, Role)
    }

    record(Item) {
        has(id, Int)
        has(label, Text)
        has(done, Bool, false)
    }

    record(Chore) {
        has(id, Int)
        has(title, Text)
        has(rotation, List(Text))  // the people who take turns at this chore, in turn order
        has(assignee, Maybe(Text), nothing)  // whose turn it is now; nothing: nobody has it yet
        has(due, Date)
        has(everyDays, Int)  // when done, it is due again this many days after that day
        has(items, List(Item), listOf())  // the checklist; every item is ticked before the chore is done
    }

    record(Completion) {
        has(id, Int)
        has(chore, ref(Chore))
        has(title, Text)  // the chore's title when it was done
        has(who, Text)
        has(at, DateTime)
    }

    everyEndpoint { answers(401, Problem) }
    everyEndpoint { answers(403, Problem) }

    endpoint(me, GET, "/me", "the caller, as the household knows them") {
        answers(200, Person)
        answers(404, Problem)
    }

    endpoint(listChores, GET, "/chores", "every chore, the one that is due first at the top") {
        answers(200, List(Chore))
    }

    endpoint(listHistory, GET, "/history", "who did which chore and when, newest first") {
        answers(200, List(Completion))
    }

    endpoint(addChore, POST, "/chores", "adds a chore with its rotation, and announces it") {
        body(title, Title)
        body(rotation, List(Text))
        body(due, Date)
        body(everyDays, Days)
        answers(201, Chore)
        answers(400, Problem)
    }

    endpoint(addItem, POST, "/chores/{id}/items", "adds an item to a chore's checklist") {
        path(id, ref(Chore))
        body(label, Title)
        answers(201, Chore)
        answers(404, Problem)
    }

    endpoint(tickItem, POST, "/chores/{id}/items/{item}/tick", "ticks an item of a chore's checklist, or unticks it") {
        path(id, ref(Chore))
        path(item, Int)
        answers(200, Chore)
        answers(404, Problem)
    }

    endpoint(markDone, POST, "/chores/{id}/done", "marks a chore as done: it goes into the history and passes to the next person in its rotation") {
        path(id, ref(Chore))
        answers(200, Completion)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint(pickSomeone, POST, "/chores/{id}/pick", "assigns a chore that nobody has to a random person of its rotation") {
        path(id, ref(Chore))
        answers(200, Chore)
        answers(404, Problem)
        answers(409, Problem)
    }

    event(choreDone, Completion, "a chore was marked as done; it carries who did it and when")
    event(choreChanged, Chore, "a chore was added, or its checklist, its assignee or its due day changed")
}
