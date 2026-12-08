// A private operation of an app: steps its handlers share, written once and expanded where they are called.
// Each mistake on its line (tests/dsl.test.ts).
app(Counter) {
    purpose("The private operations of an app, each mistake on its line.")
    language(2)

    state {
        has(count, Int, 0)
        has(note, Text, "")
    }

    screen {
        text(count)
        text(note)
        button(up, "Up")
        button(twice, "Twice")
        button(loop, "Loop")
        button(wrong, "Wrong")
    }

    on(click, up) {
        step("call @add with amount = 1")
    }

    on(click, twice) {
        step("call @add with amount = 2")
        step("call @say")
    }

    on(click, loop) {
        step("call @ping")
    }

    on(click, wrong) {
        step("call @add")  // expect: BAD_BINDING
        step("call @add with times = 2")  // expect: UNKNOWN_NAME
        step("set @note to 'x' and call @add with amount = 1")  // expect: STEP
    }

    operation(add) {
        step("increase @count by the given @amount")
        if("@count is above 9") {
            step("call @say")
        }
    }

    operation(say) {
        step("set @note to 'counted'")
    }

    operation(say) {  // expect: DUPLICATE
        step("set @note to 'again'")
    }

    operation(ping) {
        step("call @pong")
    }

    operation(pong) {  // expect: CYCLE
        step("call @ping")
    }

    operation(reset, "back to zero") {  // expect: SYNTAX
        param(to, Int)  // expect: SYNTAX
        step("set @count to 0")
    }

    example("counting") {
        click(up)
        see(count, 1)
        click(twice)
        see(count, 3)
        see(note, "counted")
    }
}
