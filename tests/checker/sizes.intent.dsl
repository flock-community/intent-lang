app("SizeChecks") {
    purpose("Sizes: the host shows the app compact or standard.")
    language(2)

    sizes(Compact, Standard)
    sizes(Small, Large)  // expect: DUPLICATE

    state {
        has("count", Int, 0)
    }

    screen {
        text("count") {
            visibleWhen("@size is @Standard")
        }
    }

    example("sizes") {
        size(Standard)
        see(count, "0")
        size(Huge)  // expect: UNKNOWN_NAME
    }
}
