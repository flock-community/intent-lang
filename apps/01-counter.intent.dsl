app("Counter") {
    purpose("Count things up and down, never below zero.")
    language(2)
    state {
        has("count", Int, 0)
    }

    screen {
        text("count")
        button("down", "−") {
            enabledWhen("@count is above 0")
        }
        button("up", "+")
        button("reset", "Reset")
    }

    on(click, up) {
        step("increase @count by 1")
    }

    on(click, down) {
        step("decrease @count by 1")
    }

    on(click, reset) {
        step("set @count to 0")
    }

    example("counting up and down") {
        click(up)
        click(up)
        see(count, 2)
        click(down)
        see(count, 1)
    }

    example("never below zero") {
        see(down, disabled)
        click(up)
        see(down, enabled)
        click(down)
        see(count, 0)
        see(down, disabled)
    }

    example("reset") {
        click(up)
        click(up)
        click(reset)
        see(count, 0)
    }
}
