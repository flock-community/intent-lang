app(SealedBody) {
    purpose("What a component's contract asks of its body, and the steps that call and publish.")
    language(3)

    // Behaviour without a contract.
    component(Open, "A counter anyone could reach into.") {  // expect: NO_CONTRACT
        state {
            has(value, Int, 0)
        }
        screen {
            button(up, "Up")
        }
        on(click, up) {
            step("increase @value by 1")
        }
    }

    // A param is a port: it stands in the contract.
    component(Loose, "A param outside the contract.") {
        contract {
            screen {
                text(label)
            }
        }
        param(start, Int, default = 0)  // expect: SYNTAX
        screen {
            text(label, "{start}")
        }
    }

    // The contract comes first.
    component(Late, "The contract after the body.") {
        screen {
            text(label, "Late")
        }
        contract {  // expect: SYNTAX
            screen {
                text(label)
            }
        }
    }

    // The body keeps the contract.
    component(Broken, "A body that does not keep its contract.") {
        contract {
            param(start, Int, "the number it starts from", default = 0)
            provides(value, Int, "the number as it stands")
            provides(double, Int, "twice the number")  // expect: CONTRACT
            provides(shown, Text, "the number in words")
            operation(reset, "back to the start")  // expect: CONTRACT
            operation(add, "adds that much") {
                param(amount, Int)
            }
            operation(total, "the sum so far") {
                returns(Int)  // expect: NOT_YET
            }
            event(changed, Int, "the number as it stands now")
            screen {
                text(label)
                button(up)  // expect: CONTRACT
                field(down)  // expect: CONTRACT
            }
        }
        state {
            has(value, Int, 0)
        }
        derive {
            let(shown, Int, "@value + @start")  // expect: CONTRACT
        }
        screen {
            text(label, "{shown}")
            button(down, "Down")
        }
        on(click, down) {
            step("publish @changed with @value")
            step("decrease @value by 1")  // expect: PUBLISH_LAST
        }
        operation(add) {
            step("increase @value by the given @amount")
            step("increase @value by the given @extra")  // expect: UNKNOWN_NAME
            step("publish @gone with @value")  // expect: CONTRACT
        }
        operation(total) {
            step("set @value to @value and publish @changed with @value")  // expect: STEP
        }
        operation(add) {  // expect: DUPLICATE
            step("increase @value by 2")
        }
    }

    // A cycle of calls never ends.
    component(Loop, "Two operations that call each other.") {
        contract {
            operation(ping, "starts")
            event(done, Int, "how often")
            screen {
                button(go)
            }
        }
        state {
            has(count, Int, 0)
        }
        screen {
            button(go, "Go")
        }
        on(click, go) {
            step("call @ping")
        }
        operation(ping) {
            step("increase @count by 1")
            step("call @pong")
        }
        operation(pong) {  // expect: CYCLE
            step("call @ping")
        }
        operation(tell) {
            step("publish @done with @count")
        }
    }

    component(Bell, "Tells when it is rung.") {
        contract {
            operation(ring, "rings the bell")
            event(rang, Int, "how often it rang")
            screen {
                button(pull)
            }
        }
        state {
            has(times, Int, 0)
        }
        screen {
            button(pull, "Pull")
        }
        on(click, pull) {
            step("call @ring")
        }
        operation(ring) {
            step("increase @times by 1")
            step("publish @rang with @times")
        }
    }

    state {
        has(heard, Int, 0)
    }

    screen {
        text(count, "{heard}")
        use(open, Open)
        use(loose, Loose)
        use(late, Late)
        use(broken, Broken)
        use(loop, Loop)
        use(bell, Bell)
    }

    // The event's handler asks for the operation that publishes it.
    on(event, bell.rang) {  // expect: CYCLE
        step("set @heard to its body")
        step("call @bell.ring")
    }

    on(event, bell.rang) {  // expect: DUPLICATE
        step("set @heard to 0")
    }

    example("ringing") {
        click(bell.pull)
        see(count, "1")
    }
}
