bundle("std.feedback") {
    purpose("Telling people what just happened.")
    language(2)

    component("Toast") {
        look("A short message that floats at the bottom right until it is dismissed.")
        state {
            has("message", Text, "")  // set it to show a message; empty means no toast
        }
        screen {
            text("message", as = toast) {
                visibleWhen("{message} is not empty")
            }
            button("dismiss", "Dismiss", as = icon) {
                visibleWhen("{message} is not empty")
            }
        }
        on(click, dismiss) {
            step("clear {message}")
        }
        rules {
            rule("Setting {message} replaces the message on screen at once; it stays until it is dismissed or replaced.")
        }
    }
}
