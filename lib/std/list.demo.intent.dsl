app("PagerDemo") {
    purpose("Proves std.list.Pager: twelve numbers, five per page.")
    language(2)

    import(std.list)

    record("Number") {
        has("label", Text)
    }

    state {
        has("numbers", List(Number)) {
            columns(label)
            row("one")
            row("two")
            row("three")
            row("four")
            row("five")
            row("six")
            row("seven")
            row("eight")
            row("nine")
            row("ten")
            row("eleven")
            row("twelve")
        }
        has("filter", Text, "")
    }

    derive {
        let("matching", "the @numbers whose @label contains @filter")
    }

    screen {
        field("filter", "Filter")
        list("shown", of = Number, is = "@pager.visible") {
            text("label")
        }
        use("pager", Pager) {
            set(items, matching)
            set(size, 5)
        }
    }

    always {
        see(shown, rows = atMost(5))
    }

    example("the first page") {
        see(shown, rows = 5)
        see(label, "one", row = 1)
        see(pager.pageInfo, "Page 1 of 3")
        see(pager.previous, disabled)
        see(pager.next, enabled)
    }

    example("paging to the end and back") {
        click(pager, part = "next")
        see(label, "six", row = 1)
        click(pager, part = "next")
        see(shown, rows = 2)
        see(label, "twelve", row = 2)
        see(pager.pageInfo, "Page 3 of 3")
        see(pager.next, disabled)
        click(pager, part = "previous")
        see(pager.pageInfo, "Page 2 of 3")
    }

    example("the page follows a shorter list") {
        click(pager, part = "next")
        click(pager, part = "next")
        see(pager.pageInfo, "Page 3 of 3")
        type("e", into = filter)
        see(pager.pageInfo, "Page 2 of 2")
        see(pager.next, disabled)
    }
}
