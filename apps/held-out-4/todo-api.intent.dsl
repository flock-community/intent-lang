app(TodoApi) {
    purpose("The to-do list over HTTP. Everyone with a key sees the list and works on it; only an item's owner may delete it. A done item never changes.")
    language(2)

    profile(api)

    contract {
        endpoint(listItems, GET, "/items", "the items, in the order they were added") {
            answers(200, List(Item))
        }

        endpoint(addItem, POST, "/items", "adds an item that belongs to the caller") {
            body(title, Text)
            body(due, Maybe(Date))
            answers(201, Item)
            answers(400, Problem)
        }

        endpoint(finishItem, POST, "/items/{id}/done", "marks an item as done; done twice is done once") {
            path(id, ref(Item))
            answers(200, Item)
            answers(404, Problem)
        }

        endpoint(deleteItem, DELETE, "/items/{id}", "removes an item that is not done; only its owner may") {
            path(id, ref(Item))
            answers(204)
            answers(404, Problem)
            answers(409, Problem)
        }

        endpoint(addSubtask, POST, "/items/{id}/subtasks", "adds a subtask to an item that is not done") {
            path(id, ref(Item))
            body(label, Text)
            answers(201, Item)
            answers(400, Problem)
            answers(404, Problem)
            answers(409, Problem)
        }

        endpoint(setSubtask, POST, "/items/{id}/subtasks/{subtaskId}", "says whether a subtask is finished") {
            path(id, ref(Item))
            path(subtaskId, Int)
            body(finished, Bool)
            answers(200, Item)
            answers(404, Problem)
            answers(409, Problem)
        }

        endpoint(removeSubtask, DELETE, "/items/{id}/subtasks/{subtaskId}", "removes a subtask from an item that is not done") {
            path(id, ref(Item))
            path(subtaskId, Int)
            answers(200, Item)
            answers(404, Problem)
            answers(409, Problem)
        }
    }

    examplesStartAt("2026-09-24 09:00")

    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-1", "Ann")
            row("k-bob-2", "Bob")
        }
    }

    record(Subtask) {
        has(id, Int)
        has(label, Text)
        has(finished, Bool, false)
    }

    record(Item) {
        has(id, Int)
        has(title, Text)
        has(owner, Text)  // the caller who added it
        has(done, Bool, false)
        has(due, Maybe(Date), nothing)
        has(subtasks, List(Subtask), listOf())
    }

    state {
        stored(items, List(Item)) {
            columns(id, title, owner, due, subtasks)
            row(1, "Buy milk", "Ann", date("2026-09-25"), listOf(recordOf(id = 1, label = "Oat milk"), recordOf(id = 2, label = "Whole milk")))
            row(2, "Call mum", "Bob", nothing, listOf())
        }
    }

    everyEndpoint { answers(401, Problem) }
    everyEndpoint { answers(403, Problem) }

    access {
        rule("any caller may call @listItems, @addItem, @finishItem, @addSubtask, @setSubtask and @removeSubtask")
        rule("any caller may call @deleteItem when that item's @owner is the @caller: 'Only the owner may delete this item'")
    }

    endpoint(listItems) {
        answer("200 with @items")
    }

    endpoint(addItem) {
        if("@body.title is blank") {
            answer("400 'Title is required'")
        }
        step("add an @Item to the end of @items with @id = the highest @id in @items + 1, or 1 when there is none, @title = @body.title, trimmed, @owner = the @caller, @due = @body.due")
        answer("201 with the new item")
    }

    endpoint(finishItem) {
        if("that item does not exist") {
            answer("404 'No such item'")
        }
        if("that item's @done is true") {
            answer("200 with that item")
        }
        step("set that item's @done to true")
        answer("200 with that item")
    }

    endpoint(deleteItem) {
        if("that item does not exist") {
            answer("404 'No such item'")
        }
        if("that item's @done is true") {
            answer("409 'A done item cannot change'")
        }
        step("remove that item from @items")
        answer("204")
    }

    endpoint(addSubtask) {
        if("that item does not exist") {
            answer("404 'No such item'")
        }
        if("that item's @done is true") {
            answer("409 'A done item cannot change'")
        }
        if("@body.label is blank") {
            answer("400 'Label is required'")
        }
        step("add a @Subtask to the end of that item's @subtasks with @id = the highest @id in that item's @subtasks + 1, or 1 when there is none, @label = @body.label, trimmed")
        answer("201 with that item")
    }

    endpoint(setSubtask) {
        if("that item does not exist") {
            answer("404 'No such item'")
        }
        if("there is no subtask in that item's @subtasks whose @id is @subtaskId") {
            answer("404 'No such subtask'")
        }
        if("that item's @done is true") {
            answer("409 'A done item cannot change'")
        }
        step("set that subtask's @finished to @body.finished")
        answer("200 with that item")
    }

    endpoint(removeSubtask) {
        if("that item does not exist") {
            answer("404 'No such item'")
        }
        if("there is no subtask in that item's @subtasks whose @id is @subtaskId") {
            answer("404 'No such subtask'")
        }
        if("that item's @done is true") {
            answer("409 'A done item cannot change'")
        }
        step("remove that subtask from that item's @subtasks")
        answer("200 with that item")
    }

    always {
        rule("an @Item whose @done was true never changes")
    }

    example("anyone with a key sees the list") {
        call(listItems, as("Bob"))
        see(listItems.status, 200)
        see(listItems.body, rows = 2)
        see(listItems.`body[1]`.title, "Buy milk")
        see(listItems.`body[2]`.due, nothing)
    }

    example("no key, no list") {
        call(listItems)
        see(listItems.status, 401)
    }

    example("adding an item makes the caller its owner") {
        call(addItem, as("Bob"), title = "  Water plants ", due = date("2026-09-26"))
        see(addItem.status, 201)
        see(addItem.body.id, 3)
        see(addItem.body.title, "Water plants")
        see(addItem.body.owner, "Bob")
        see(addItem.body.due, date("2026-09-26"))
    }

    example("a blank title is refused") {
        call(addItem, as("Ann"), title = "   ", due = nothing)
        see(addItem.status, 400)
        see(addItem.body.error, "Title is required")
    }

    example("the owner deletes their item") {
        call(deleteItem, as("Ann"), id = 1)
        see(deleteItem.status, 204)
        call(listItems, as("Ann"))
        see(listItems.body, rows = 1)
        see(listItems.`body[1]`.title, "Call mum")
    }

    example("someone else may not delete it") {
        call(deleteItem, as("Bob"), id = 1)
        see(deleteItem.status, 403)
        see(deleteItem.body.error, "Only the owner may delete this item")
        see(`audit[1]`.decision, "refused")
        call(listItems, as("Bob"))
        see(listItems.body, rows = 2)
    }

    example("deleting an item that is not there") {
        call(deleteItem, as("Ann"), id = 9)
        see(deleteItem.status, 404)
    }

    example("a done item stays as it is") {
        call(finishItem, as("Bob"), id = 1)
        see(finishItem.status, 200)
        see(finishItem.body.done, true)
        call(deleteItem, as("Ann"), id = 1)
        see(deleteItem.status, 409)
        see(deleteItem.body.error, "A done item cannot change")
        call(addSubtask, as("Ann"), id = 1, label = "Skimmed")
        see(addSubtask.status, 409)
        call(setSubtask, as("Ann"), id = 1, subtaskId = 1, finished = true)
        see(setSubtask.status, 409)
        call(removeSubtask, as("Ann"), id = 1, subtaskId = 1)
        see(removeSubtask.status, 409)
    }

    example("finishing an item that is not there") {
        call(finishItem, as("Ann"), id = 9)
        see(finishItem.status, 404)
    }

    example("subtasks") {
        call(addSubtask, as("Bob"), id = 2, label = "Ask about Sunday")
        see(addSubtask.status, 201)
        see(addSubtask.body.subtasks, rows = 1)
        see(addSubtask.body.`subtasks[1]`.label, "Ask about Sunday")
        call(setSubtask, as("Bob"), id = 2, subtaskId = 1, finished = true)
        see(setSubtask.status, 200)
        see(setSubtask.body.`subtasks[1]`.finished, true)
        call(removeSubtask, as("Ann"), id = 1, subtaskId = 1)
        see(removeSubtask.status, 200)
        see(removeSubtask.body.subtasks, rows = 1)
        see(removeSubtask.body.`subtasks[1]`.label, "Whole milk")
    }

    example("a blank subtask and a missing subtask") {
        call(addSubtask, as("Ann"), id = 1, label = " ")
        see(addSubtask.status, 400)
        see(addSubtask.body.error, "Label is required")
        call(setSubtask, as("Ann"), id = 1, subtaskId = 7, finished = true)
        see(setSubtask.status, 404)
        see(setSubtask.body.error, "No such subtask")
        call(removeSubtask, as("Ann"), id = 1, subtaskId = 7)
        see(removeSubtask.status, 404)
        call(addSubtask, as("Ann"), id = 9, label = "Anything")
        see(addSubtask.status, 404)
    }
}
