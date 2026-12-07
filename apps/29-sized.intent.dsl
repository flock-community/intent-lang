app("Sized") {
    purpose("A notes widget a host shows compact (the count only) or standard (the count and the list).")
    language(2)

    sizes(Compact, Standard)

    record("Note") {
        has("id", Int)
        has("text", Text)
    }

    state {
        has("notes", List(Note)) {
            columns(id, text)
            row(1, "Buy milk")
            row(2, "Call Ann")
        }
    }

    screen {
        text("count", "{the number of @notes} notes")
        list("notes", of = Note) {
            visibleWhen("@size is @Standard")
            text("text")
        }
        text("more", "Open for more") {
            visibleWhen("@size is @Compact")
        }
    }

    example("compact shows the count") {
        see(count, "2 notes")
        see(notes, hidden)
        see(more, "Open for more")
    }

    example("standard shows the list") {
        size(Standard)
        see(notes, rows = 2)
        see(text, "Buy milk", row = 1)
        see(more, hidden)
        size(Compact)
        see(notes, hidden)
    }
}
