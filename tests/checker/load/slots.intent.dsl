app("Slots") {
    purpose("1.1: typed params bind a component's type parameter; slots must be filled, and only the slots it has.")
    language(2)

    record("Person") {
        has("name", Text)
    }

    record("Pet") {
        has("name", Text)
    }

    component("Pair", of = T) {
        param("left", List(T))
        param("right", List(T))
        screen {
            list("a", of = T, is = "@left") {
                slot("cells")
            }
            list("b", of = T, is = "@right") {
                text("name")
            }
        }
    }

    component("Box") {
        param("size", Int, default = 1)
        screen {
            slot("body")
        }
    }

    state {
        has("people", List(Person), listOf())
        has("pets", List(Pet), listOf())
        has("count", Int, 0)
    }

    screen {
        use("p", Pair) {
            set(left, people)
            set(right, pets)  // expect: TYPE
            fill(cells) {
                text("name")  // expect: DUPLICATE
            }
        }
        use("q", Pair) {  // expect: BAD_BINDING
            set(left, people)
            set(right, people)
        }
        use("r", Box) {  // expect: UNKNOWN_NAME
            fill(body) {
                text("shown", "{@count}")
            }
            fill(footer) {
                text("other", "x")
            }
        }
        use("s", Box) {  // expect: BAD_BINDING
            set(size, count)
        }
    }

    example("nothing") {
        see(shown, "0")
    }
}
