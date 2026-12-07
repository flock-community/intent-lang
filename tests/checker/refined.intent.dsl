app("Refined") {
    purpose("Refined types: seed data and defaults must satisfy their rule.")
    language(2)

    refined("Email", Text, matching = "[^@\s]+@[^@\s]+\.[^@\s]+")
    refined("Age", Int, min = 0, max = 150)
    refined("Broken", Int, min = 10, max = 1)  // expect: BAD_BINDING
    refined("Wrong", Text, min = 1)  // expect: SYNTAX
    refined("Title", Text, minLength = 1, maxLength = 5)
    refined("Short", Text, maxLength = 3)
    refined("Backwards", Text, minLength = 9, maxLength = 2)  // expect: BAD_BINDING

    record("Person") {
        has("mail", Email)
        has("age", Age)
    }

    state {
        has("people", List(Person)) {
            columns(mail, age)
            row("ann@x.nl", 30)
            row("not-an-email", 31)  // expect: BAD_BINDING
            row("bo@y.org", 200)  // expect: BAD_BINDING
        }
        has("contact", Email, "nobody")  // expect: BAD_BINDING
        has("title", Title, "Hello")
        has("empty", Title, "")  // expect: BAD_BINDING
        has("long", Title, "Hello!")  // expect: BAD_BINDING
        has("emoji", Short, "🎉🎉🎉")
    }

    screen {
        list("people", of = Person) {
            text("mail")
        }
    }

    example("people") {
        see(people, rows = 3)
    }
}
