bundle(tests.counter) {
    purpose("A counter that says when it moves and when it is full.")
    language(3)

    record(Mark) {
        has(label, Text)
        has(at, Int)
    }

    component(Counter, "A number that counts up to a limit.") {
        contract {
            param(limit, Int, "the highest number it counts to")
            provides(count, Int, "the number as it stands")
            operation(reset, "starts again at 0")
            event(step, Int, "the number after each move")
            event(reached, Mark, "said when the limit is reached")
            screen {
                button(more)
            }
            always {
                see(count, atMost(limit))
            }
            example("counting to the limit") {
                see(step, absent)
                click(more)
                see(step, 1)
                see(reached, absent)
                click(more)
                see(count, 2)
                see(reached.body.label, "full")
                see(reached.body.at, 2)
                see(more, disabled)
                call(reset)
                see(count, 0)
            }
            example("a limit of one") {
                given(limit, 1)
                click(more)
                see(more, disabled)
                see(reached.body.at, 1)
            }
        }
        state {
            has(count, Int, 0)
        }
        screen {
            button(more, "More") {
                enabledWhen("@count is below @limit")
            }
        }
        on(click, more) {
            step("increase @count by 1")
            step("publish @step with @count")
            if("@count is @limit") {
                step("publish @reached with a @Mark with @label = 'full' and @at = @count")
            }
        }
        operation(reset) {
            step("set @count to 0")
        }

        examplesWith {
            set(limit, 2)
        }
    }
}
