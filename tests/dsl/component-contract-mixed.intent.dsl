// A contract of its own is of one kind: the ports of a component, or the ports of a service (tests/dsl.test.ts).
contract(test.mixed, of = T) {
    purpose("A component's ports, and an endpoint that does not belong.")
    language(2)

    param(items, List(T), "the list to show")
    provides(count, Int, "how many items there are")
    screen {
        text(total)
    }
    endpoint(listItems, GET, "/items", "every item") {  // expect: SYNTAX
        answers(200, Int)
    }
    example("three items") {
        given(items, listOf(1, 2, 3))
        see(count, 3)
        see(total, "3")
    }
}
