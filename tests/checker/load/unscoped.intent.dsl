app("Unscoped") {
    purpose("Inside a component its own names are written with @, so each use gets its own; a bare one is UNSCOPED.")
    language(2)

    component("Counter") {
        param("step", default = 1)
        state {
            has("value", Int, 0)
        }
        derive {
            let("doubled", "value times 2")  // expect: UNSCOPED
            let("tripled", "@value times 3")  // expect-not: UNSCOPED
            let("label", "'on step @step'")  // expect-not: UNSCOPED
        }
        screen {
            text("shown", "{@doubled} {@tripled} {@label}")
            button("up", "Up")
        }
        on(click, up) {
            step("increase value by @step")  // expect: UNSCOPED
            step("increase @value by @step")  // expect-not: UNSCOPED
        }
    }

    screen {
        use("counter", Counter)
    }

    example("counting") {
        click(counter, part = "up")
        see(counter.shown, "8 12 on step 1")
    }
}
