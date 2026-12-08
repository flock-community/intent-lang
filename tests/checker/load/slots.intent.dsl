app(Slots) {
    purpose("1.1: typed params bind a component's type parameter; slots must be filled, and only the slots it has.")
    language(3)

    record(Person) {
        has(name, Text)
    }

    record(Pet) {
        has(name, Text)
    }

    component(Pair, of = T) {
        contract {
            param(left, List(T), "the rows of the first list")
            param(right, List(T), "the rows of the second list")
            screen {
                slot(cells)
            }
        }
        screen {
            list(a, of = T, is = "@left") {
                slot(cells)
            }
            list(b, of = T, is = "@right") {
                text(name)
            }
        }
    }

    component(Box) {
        contract {
            param(size, Int, "how large the box is", default = 1)
            screen {
                slot(body)
            }
        }
        screen {
            slot(body)
        }
    }

    state {
        has(people, List(Person), listOf())
        has(pets, List(Pet), listOf())
        has(count, Int, 0)
    }

    screen {
        use(p, Pair) {
            set(left, people)
            set(right, pets)  // expect: TYPE
            fill(cells) {
                text(name)
            }
        }
        use(q, Pair) {  // expect: BAD_BINDING
            set(left, people)
            set(right, people)
        }
        use(r, Box) {  // expect: UNKNOWN_NAME
            fill(body) {
                text(shown, "{@count}")
            }
            fill(footer) {
                text(other, "x")
            }
        }
        use(s, Box) {  // expect: BAD_BINDING
            set(size, count)
        }
    }

    example("nothing") {
        see(shown, "0")
    }
}
