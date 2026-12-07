app("KeyRefs") {
    purpose("A key that refers to its own record, and two records whose keys refer to each other: an error each, never an endless check (v72).")
    language(2)

    record("Item") {
        key("id", ref(Item))  // expect: TYPE
    }

    record("Left") {
        key("id", ref(Right))  // expect: TYPE
    }

    record("Right") {
        key("id", ref(Left))  // expect: TYPE
    }

    record("Note") {
        key("code", Decimal)  // expect: TYPE
        has("about", Text)
    }

    record("Link") {
        has("note", ref(Note))
        has("other", ref(Note))
        has("item", ref(Item))
    }

    state {
        has("items", List(Item), listOf())
        has("links", List(Link), listOf())
    }

    screen {
        text("shown", is = "the number of @items")
        button("add", "Add")
    }

    on(click, add) {
        step("add an @Item with @id = 1 to the end of @items")
    }

    example("adding") {
        click(add)
        see(shown, "1")
    }
}
