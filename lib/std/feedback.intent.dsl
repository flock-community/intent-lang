bundle(std.feedback) {
    purpose("Telling people what just happened.")
    language(2)

    component(Toast) {
        look("A short message that floats at the bottom right until it is dismissed.")
        contract {
            operation(show, "shows the message until it is dismissed or another one replaces it; an empty message shows no toast") {
                param(message, Text)
            }
            screen {
                text(message)
                button(dismiss)
            }
            example("a message shows until it is dismissed") {
                see(message, hidden)
                see(dismiss, hidden)
                call(show, message = "Saved")
                see(message, "Saved")
                click(dismiss)
                see(message, hidden)
                see(dismiss, hidden)
            }
            example("another message replaces the one on screen") {
                call(show, message = "Saved")
                call(show, message = "Sent")
                see(message, "Sent")
            }
            example("an empty message shows no toast") {
                call(show, message = "Saved")
                call(show, message = "")
                see(message, hidden)
            }
        }
        state {
            has(message, Text, "")  // the message that is shown; empty means no toast
        }
        screen {
            text(message, as = toast) {
                visibleWhen("@message is not empty")
            }
            button(dismiss, "Dismiss", as = icon) {
                visibleWhen("@message is not empty")
            }
        }
        operation(show) {
            step("set @message to the given @message")
        }
        on(click, dismiss) {
            step("clear @message")
        }
        rules {
            rule("Setting @message replaces the @message on screen at once; it stays until it is dismissed or replaced.")
        }
    }
}
