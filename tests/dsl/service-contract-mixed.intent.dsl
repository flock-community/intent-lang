// A contract of its own is of one kind: a service's contract holds no port of a component, and has no type parameter (tests/dsl.test.ts).
contract(test.mixedApi, of = T) {  // expect: SYNTAX
    purpose("A service's endpoints, and a port of a component that does not belong.")
    language(2)

    endpoint(countItems, GET, "/items/count", "how many items there are") {
        answers(200, Int)
    }
    provides(count, Int, "how many items there are")  // expect: SYNTAX
    example("none yet") {
        call(countItems)
        see(countItems.status, 200)
    }
}
