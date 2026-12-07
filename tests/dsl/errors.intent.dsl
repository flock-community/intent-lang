// What a language 2 spec is told when it is wrong: each line marked with the code it expects has that error,
// and no other line has one (tests/dsl.test.ts).
app("Errors") {
    purpose("Mistakes, each on its line.")
    language(2)
    state {
        has("count", Int, 0)
        has("draft", Text)  // expect: SYNTAX
        has("note", Text, "")
        value(total, Int, 0)  // expect: SYNTAX
        click(up)  // expect: SYNTAX
    }
    screen {
        text("count")
        text("missing")  // expect: UNKNOWN_NAME
        button("up")  // expect: SYNTAX
        button("down", "−", colour = red)  // expect: SYNTAX
        button("reset", "Reset")
        field("note", "Note") { step("no steps here") }  // expect: SYNTAX
    }
    on(click, reset) {
        step("increase @cuont by 1")  // expect: UNKNOWN_NAME
        step("set @count to #1")  // expect: SYNTAX
    }
    on(click) { }  // expect: SYNTAX
    example("counting") {
        click(reset); click(reset)  // expect: SYNTAX
        see(count, "x", row = one)  // expect: SYNTAX
        see(nowhere, 2)  // expect: UNKNOWN_NAME
        type(5, into = note)  // expect: SYNTAX
        see(count, 0)
    }
}
