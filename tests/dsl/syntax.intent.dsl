// A spec that is not dsl-lang at all: the syntax errors, and nothing else.
app("Broken") {
    purpose("A missing parenthesis and a stray brace.")
    language(2)
    state {
        has("count", Int, 0  // expect: SYNTAX
    }
}
}  // expect: SYNTAX
