app(Team) {
    purpose("A team in a table whose cells the app chooses, and a dialog that asks before someone is removed.")
    language(3)

    record(Person) {
        has(id, Int)
        has(name, Text)
        has(role, Text)
    }

    component(Table, of = T) {
        look("Rows of any record, with a count below them; what each row shows is the app's.")
        contract {
            param(rows, List(T), "the rows to show")
            screen {
                list(shown)
                slot(cells)
                text(count)
            }
            example("a row for each record, and their count below") {
                see(shown, rows = 2)
                see(label, "first", row = 1)
                see(label, "second", row = 2)
                see(count, "2 rows")
            }
        }
        screen {
            list(shown, of = T, is = "@rows", as = table) {
                slot(cells, "what each row shows")
            }
            text(count, "{the number of @rows} rows", as = caption)
        }
        examplesWith {
            record(Sample) {
                has(label, Text)
            }
            has(samples, List(Sample)) {
                columns(label)
                row("first")
                row("second")
            }
            set(rows, samples)
            fill(cells) {
                text(label)
            }
        }
    }

    component(Dialog, as = dialog) {
        look("A question over the page: its content and its actions are the app's.")
        contract {
            param(question, Text, "what the dialog asks")
            screen {
                text(title)
                slot(body)
                slot(actions)
            }
            example("the question is its title, over what the app puts in it") {
                given(question, "Remove this person?")
                see(title, "Remove this person?")
                see(note, "This cannot be undone.")
                see(agree, enabled)
            }
            example("another question, the same content") {
                given(question, "Discard the draft?")
                see(title, "Discard the draft?")
                see(note, "This cannot be undone.")
            }
        }
        screen {
            text(title, "{question}", as = title)
            slot(body, "what the dialog says or asks for")
            slot(actions, "its buttons")
        }
        examplesWith {
            fill(body) {
                text(note, "This cannot be undone.")
            }
            fill(actions) {
                button(agree, "OK")
            }
        }
    }

    state {
        has(people, List(Person)) {
            columns(id, name, role)
            row(1, "Ann", "Lead")
            row(2, "Bob", "Dev")
        }
        has(leaving, Maybe(Int), nothing)
        has(reason, Text, "")
    }

    screen {
        heading("Team")
        use(team, Table) {
            set(rows, people)
            fill(cells) {
                text(name)
                text(role, as = badge)
                button(remove, "Remove", as = danger)
            }
        }
        use(ask, Dialog) {
            set(question, "Remove this person?")
            fill(body) {
                field(reason, "Reason")
            }
            fill(actions) {
                button(confirm, "Remove", as = danger) {
                    enabledWhen("@reason is not blank")
                }
                button(cancel, "Keep", as = secondary)
            }
            visibleWhen("there is a @leaving")
        }
    }

    on(click, remove) {
        step("set @leaving to the @id of that person")
    }

    on(click, confirm) {
        step("remove the person whose @id is @leaving from @people")
        step("set @leaving to nothing")
        step("clear @reason")
    }

    on(click, cancel) {
        step("set @leaving to nothing")
        step("clear @reason")
    }

    on(dismiss, ask) {
        step("set @leaving to nothing")
        step("clear @reason")
    }

    example("removing someone after saying why") {
        see(team.shown, rows = 2)
        see(team.count, "2 rows")
        see(ask, hidden)
        click(remove, row = 2)
        see(ask.title, "Remove this person?")
        see(confirm, disabled)
        type("Moved on", into = reason)
        click(confirm)
        see(ask, hidden)
        see(team.shown, rows = 1)
        see(name, "Ann", row = 1)
        see(role, "Lead", row = 1)
    }

    example("Escape keeps them too") {
        click(remove, row = 2)
        type("Typo", into = reason)
        press(Escape)
        see(ask, hidden)
        see(team.count, "2 rows")
        click(remove, row = 2)
        see(reason, "")
    }

    example("keeping them") {
        click(remove, row = 1)
        click(cancel)
        see(ask, hidden)
        see(team.count, "2 rows")
    }
}
