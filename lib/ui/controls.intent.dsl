bundle(ui.controls) {
    purpose("Small controls that keep a value in bounds.")
    language(3)

    component(Stepper) {
        look("A number from 0 up to a highest value, one step at a time.")
        contract {
            param(highest, Int, "the highest value the number can reach", default = 10)
            provides(value, Int, "the number as it stands, from 0 up to the highest value")
            screen {
                button(down)
                text(shown)
                button(up)
            }
            example("never past its bounds") {
                see(shown, "0")
                see(value, 0)
                see(down, disabled)
                click(up)
                click(up)
                see(shown, "2")
                see(value, 2)
                see(up, disabled)
                click(down)
                see(shown, "1")
            }
        }
        state {
            has(value, Int, 0)
        }
        screen {
            button(down, "−", as = icon) {
                enabledWhen("@value is above 0")
            }
            text(shown, "{value}", as = stat)
            button(up, "+", as = icon) {
                enabledWhen("@value is below @highest")
            }
        }
        on(click, down) {
            step("decrease @value by 1")
        }
        on(click, up) {
            step("increase @value by 1")
        }

        examplesWith {
            set(highest, 2)
        }
    }
}
