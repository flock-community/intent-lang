bundle(tests.unproven) {
    purpose("Ports that no example in the contract reaches.")
    language(2)

    component(Counter, "A number that counts up and down.") {
        contract {
            provides(count, Int, "the number as it stands")
            operation(reset, "starts again at 0")
            event(step, Int, "the number after each move")
            screen {
                button(more)
                button(less)
            }
            example("one more") {
                click(more)
                see(more, enabled)
            }
        }
        state {
            has(count, Int, 0)
        }
        screen {
            button(more, "More")
            button(less, "Less")
        }
        on(click, more) {
            step("increase @count by 1")
            step("publish @step with @count")
        }
        on(click, less) {
            step("decrease @count by 1")
        }
        operation(reset) {
            step("set @count to 0")
        }
    }

    component(Label, "A line of text.") {
        contract {
            param(words, Text, "what it says")
            screen {
                text(line)
            }
        }
        screen {
            text(line, "{words}")
        }
    }
}
