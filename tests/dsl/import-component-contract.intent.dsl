// The contract of a component is named by the component that implements it, never imported (tests/dsl.test.ts).
app(Imports) {
    purpose("Imports a contract.")
    language(2)
    import(std.pager)  // expect: BAD_BINDING

    state {
        has(n, Int, 0)
    }
    screen {
        text(shown, is = "@n")
    }
    example("nothing yet") {
        see(shown, "0")
    }
}
