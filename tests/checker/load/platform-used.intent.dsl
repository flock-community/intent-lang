app(PlatformUsed) {
    purpose("A platform's operations are done at once, in the app's own build: it is imported. `uses` names a contract whose operations answer later.")
    language(2)

    import(std.crypto)  // expect-not: BAD_BINDING

    uses(std.crypto, as = crypto)  // expect: BAD_BINDING

    state {
        has(text, Text, "")
    }

    derive {
        let(digest, "the @sha256 of @text")
    }

    screen {
        field(text, "Text")
        text(digest)
    }

    example("the hash of nothing") {
        see(digest, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
    }
}
