app("Handlers") {
    purpose("`on event` and `on answer` without the client's event or endpoint, and a design key an object already has: said plainly (v72).")
    language(2)

    design {
    }

    state {
        has("count", Int, 0)
    }

    screen {
        text("shown", is = "@count")
    }

    on(event, of = tickets) {  // expect: SYNTAX
        step("increase @count by 1")
    }

    on(answer, of = tickets) {  // expect: SYNTAX
        step("increase @count by 1")
    }

    example("e") {
        see(shown, "0")
    }
}
