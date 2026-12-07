app("Hash") {
    purpose("Show the SHA-256 of what you type, computed by the installation's reviewed code.")
    language(2)
    import(std.crypto)

    state {
        has("draft", Text, "")
    }

    screen {
        text("heading", "SHA-256")
        field("draft")
        text("digest", is = "the @sha256 of @draft")
    }

    example("nothing typed yet") {
        see(digest, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
    }

    example("the standard's vector") {
        type("abc", into = draft)
        see(digest, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
    }
}
