app("Press") {
    purpose("1.1: `press Escape` dismisses a dialog the app handles (`on dismiss`); other keys are not in the language yet.")
    language(2)

    state {
        has("open", Bool, true)
    }

    screen {
        section("ask", as = dialog) {
            visibleWhen("@open")
            text("question", "Sure?")
        }
        section("side", as = drawer) {
            text("note", "x")
        }
    }

    on(dismiss, ask) {
        step("set @open to false")
    }

    example("keys") {
        press(Escape)  // expect-not: STEP
        press(Escape, in = ask)  // expect-not: STEP
        press(Escape, in = side)  // expect: STEP
        press(Tab)  // expect: NOT_YET
    }
}
