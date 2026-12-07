platform("my.hash") {  // expect: SYNTAX
    purpose("A platform whose function line was removed: the example's call is unknown, and nothing says `undefined` (v72).")
    language(2)

    example("a vector") {
        call(sha256, text = "")  // expect: UNKNOWN_NAME
        see(sha256, "x")
    }
}
