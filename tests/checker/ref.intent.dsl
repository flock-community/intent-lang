app("RefKeys") {
    purpose("A `ref X` field holds the key of X: the field marked `key`, or the field named `id`, never a field's position.")
    language(2)

    record("Author") {
        has("name", Text)
        has("id", Int)
    }

    record("Book") {
        has("title", Text)
        has("author", ref(Author))  // expect-not: NO_KEY
    }

    record("Country") {
        has("name", Text)
        key("code", Text)
    }

    record("Visit") {
        has("country", ref(Country))  // expect-not: NO_KEY
    }

    record("Twice") {
        key("a", Int)
        key("b", Int)  // expect: DUPLICATE
    }

    record("Tag") {
        key("on", Date)  // expect: TYPE
    }

    record("Plain") {
        has("label", Text)
    }

    record("Note") {
        has("text", Text)
        has("tag", ref(Tag))
        has("plain", ref(Plain))  // expect: NO_KEY
        has("missing", ref(Nope))  // expect: UNKNOWN_NAME
    }

    state {
        has("books", List(Book)) {
            columns(title, author)
            row("Emma", 1)
            row("Nope", "Austen")  // expect: BAD_BINDING
        }
        has("lastPlain", Maybe(ref(Plain)), nothing)  // expect: NO_KEY
        has("visits", List(Visit)) {
            columns(country)
            row("NL")
        }
    }

    screen {
        text("ok", "ok")
    }
}
