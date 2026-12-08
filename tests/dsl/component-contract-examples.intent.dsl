// The contract of a component, on its own: its examples give its params and call its operations (tests/dsl.test.ts).
contract(test.counter) {
    purpose("A number that goes up by a step.")
    language(2)

    param(step, Int, "how much one click adds", default = 1)
    provides(count, Int, "the number so far")
    provides(count, Int, "the number so far, again")  // expect: DUPLICATE
    operation(reset, "starts again at zero")
    screen {
        text(shown)
        button(add)
    }
    always {
        rule("the count never goes down")  // expect: NOT_YET
    }
    example("one click adds the step") {
        given(pace, 2)  // expect: UNKNOWN_NAME
        click(add)
        see(shown, "2")
        call(restart)  // expect: UNKNOWN_NAME
        call(reset, to = 0)  // expect: UNKNOWN_NAME
        see(count, 0)
    }
}
