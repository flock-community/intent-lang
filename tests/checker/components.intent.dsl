app(Components) {
    purpose("A same-file behaviour component, `use` with modifiers, `as` on its own line, and names that used to be reserved.")
    language(3)

    component(Counter, "A small counter.", as = card) {
        contract {
            param(start, Int, "the number it starts from", default = 0)
            param(step, Int, "how much a click adds")
            screen {
                text(label)
                button(up)
            }
        }
        state {
            has(value, Int, 0)
        }
        derive {
            let(shown, "{value} + {start}")
        }
        screen {
            text(label, "{shown}")
            button(up, "Up", as = primary)
        }
        on(click, up) {
            step("increase {value} by {step}")
        }
    }

    record(Event) {
        has(title, Text)
    }

    state {
        has(event, Text, "")
        has(showCounter, Bool, true)
    }

    screen {
        field(event, "Event")
        text(summary, is = "the event's title, with every word capitalised, followed by a dash and the length of the text", as = caption)
        use(counter, Counter) {
            set(step, 2)
            visibleWhen("showCounter")
            look("narrow")
        }
        use(broken, Counter)  // expect: BAD_BINDING
        use(other, Missing) {  // expect: UNKNOWN_NAME
            set(step, 1)
            set(colour, red)  // not reported: the component itself is missing
        }
    }

    example("counting") {
        click(counter.up)
        see(counter.label, "2")
        see(summary, "")
    }
}
