app("Tones") {
    purpose("1.1: tones say what a state means; one default; only real tones; a check of a tone needs one.")
    language(2)

    state {
        has("left", Int, 0)
    }

    screen {
        text("level", "{left} left") {
            tone(danger, when = "@left is 0")  // expect-not: UNKNOWN_NAME
            tone(red, when = "@left is 1")  // expect: UNKNOWN_NAME
            tone(success)
            tone(info)  // expect: DUPLICATE
        }
        text("plain", "x")
        list("rows", of = Text, is = "[]") {
            tone(muted)  // expect: SYNTAX
        }
    }

    example("tones") {
        see(level, tone = danger)
        see(level, tone = warning)  // expect: STEP
        see(plain, tone = none)  // expect: STEP
        see(level, tone = purple)  // expect: UNKNOWN_NAME
    }
}
