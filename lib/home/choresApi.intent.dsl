contract("home.choresApi") {
    language(2)

    choice("Role", Member, Parent)

    refined("Title", Text, minLength = 1, maxLength = 60)
    refined("Days", Int, min = 1, max = 365)

    record("Person") {
        has("who", Text)  // a person in the household, as the key layer names them
        has("role", Role)
    }

    record("Item") {
        has("id", Int)
        has("label", Text)
        has("done", Bool, false)
    }

    record("Chore") {
        has("id", Int)
        has("title", Text)
        has("rotation", List(Text))  // the people who take turns at this chore, in turn order
        has("assignee", Maybe(Text), nothing)  // whose turn it is now; nothing: nobody has it yet
        has("due", Date)
        has("everyDays", Int)  // when done, it is due again this many days after that day
        has("items", List(Item), listOf())  // the checklist; every item is ticked before the chore is done
    }

    record("Completion") {
        has("id", Int)
        has("chore", ref(Chore))
        has("title", Text)  // the chore's title when it was done
        has("who", Text)
        has("at", DateTime)
    }

    everyEndpoint { answers(401, Problem) }
    everyEndpoint { answers(403, Problem) }

    endpoint("me", GET, "/me") {
        answers(200, Person)
        answers(404, Problem)
    }

    endpoint("listChores", GET, "/chores") {
        answers(200, List(Chore))
    }

    endpoint("listHistory", GET, "/history") {
        answers(200, List(Completion))
    }

    endpoint("addChore", POST, "/chores") {
        body("title", Title)
        body("rotation", List(Text))
        body("due", Date)
        body("everyDays", Days)
        answers(201, Chore)
        answers(400, Problem)
    }

    endpoint("addItem", POST, "/chores/{id}/items") {
        path("id", ref(Chore))
        body("label", Title)
        answers(201, Chore)
        answers(404, Problem)
    }

    endpoint("tickItem", POST, "/chores/{id}/items/{item}/tick") {
        path("id", ref(Chore))
        path("item", Int)
        answers(200, Chore)
        answers(404, Problem)
    }

    endpoint("markDone", POST, "/chores/{id}/done") {
        path("id", ref(Chore))
        answers(200, Completion)
        answers(404, Problem)
        answers(409, Problem)
    }

    endpoint("pickSomeone", POST, "/chores/{id}/pick") {
        path("id", ref(Chore))
        answers(200, Chore)
        answers(404, Problem)
        answers(409, Problem)
    }

    event("choreDone", Completion)
    event("choreChanged", Chore)
}
