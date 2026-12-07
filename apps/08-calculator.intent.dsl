app("Calculator") {
    purpose("A pocket calculator that works like the cheap ones: operations happen in the order they are typed, without precedence.")
    language(2)
    record("Key") {
        has("label", Text)
    }

    choice("Op", Plus, Minus, Times, Divide)

    state {
        has("keys", List(Key)) {
            columns(label)
            row("7")
            row("8")
            row("9")
            row("÷")
            row("4")
            row("5")
            row("6")
            row("×")
            row("1")
            row("2")
            row("3")
            row("−")
            row("0")
            row(".")
            row("=")
            row("+")
        }
        has("display", Text, "0")
        has("acc", Decimal, 0)  // the running result
        has("pending", Maybe(Op), nothing)
        has("typing", Bool, false)  // true while the user is typing a number
        has("failed", Bool, false)
    }

    screen {
        text("display")
        list("keys", of = Key) {
            button("press", is = "@label")
        }
        button("clear", "C")
    }

    on(click, press) {
        if("@failed") {
            stop
        }
        step("a digit: if @typing, append it to @display (but a @display of '0' is replaced by the digit, and at most 12 digits are kept: more are ignored); if not @typing, @display becomes the digit and @typing becomes true")
        step("'.': if @typing and @display has no '.', append it; if @typing and @display has a '.', ignore it; if not @typing, @display becomes '0.' and @typing becomes true")
        step("an operator (÷ × − +): if there is a @pending and @typing, first compute @acc <@pending> @display and show the result; if there is no @pending, @acc becomes the number on @display; then @pending becomes this operator and @typing becomes false (so pressing two operators in a row just replaces @pending)")
        step("'=': if there is a @pending, compute @acc <@pending> @display, show the result, and set @pending to nothing and @typing to false; otherwise do nothing")
    }

    on(click, clear) {
        step("go back to the initial state")
    }

    rules {
        rule("Computing a result: dividing by 0 sets @failed and shows 'Error'; so does a result whose size is 1000000000000 or more. Otherwise @acc becomes the result and @display shows it with Fmt.decimal 8.")
        rule("When @typing, @display shows exactly the typed characters.")
        rule("The number on @display is what it shows, with a '.' at the end ignored: '870.' is 870.")
    }

    example("no precedence") {
        click(press, row = "2")
        click(press, row = "+")
        click(press, row = "3")
        click(press, row = "×")
        see(display, "5")
        click(press, row = "4")
        click(press, row = "=")
        see(display, "20")
    }

    example("decimals") {
        click(press, row = "1")
        click(press, row = "÷")
        click(press, row = "3")
        click(press, row = "=")
        see(display, "0.33333333")
        click(press, row = ".")
        click(press, row = "1")
        click(press, row = "+")
        click(press, row = ".")
        click(press, row = "2")
        click(press, row = "=")
        see(display, "0.3")
    }

    example("typing numbers") {
        see(display, "0")
        click(press, row = "0")
        see(display, "0")
        click(press, row = "1")
        click(press, row = "2")
        click(press, row = ".")
        click(press, row = "5")
        click(press, row = ".")
        click(press, row = "3")
        see(display, "12.53")
    }

    example("operators in a row") {
        click(press, row = "2")
        click(press, row = "×")
        click(press, row = "−")
        click(press, row = "3")
        click(press, row = "=")
        see(display, "-1")
    }

    example("going on after equals") {
        click(press, row = "2")
        click(press, row = "+")
        click(press, row = "3")
        click(press, row = "=")
        click(press, row = "×")
        click(press, row = "4")
        click(press, row = "=")
        see(display, "20")
        click(press, row = "=")
        see(display, "20")
        click(press, row = "7")
        see(display, "7")
    }

    example("division by zero") {
        click(press, row = "5")
        click(press, row = "÷")
        click(press, row = "0")
        click(press, row = "=")
        see(display, "Error")
        click(press, row = "3")
        see(display, "Error")
        click(clear)
        see(display, "0")
        see(press, "+", row = 16)
    }

    example("twelve digits at most") {
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        click(press, row = "9")
        see(display, "999999999999")
        click(press, row = "+")
        click(press, row = "1")
        click(press, row = "=")
        see(display, "Error")
    }

    example("a point at the end counts as nothing") {
        click(press, row = "8")
        click(press, row = ".")
        click(press, row = "−")
        click(press, row = "3")
        click(press, row = "=")
        see(display, "5")
    }
}
