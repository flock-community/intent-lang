bundle("std.text") {
    purpose("Common kinds of text, each with one precise rule.")
    language(2)

    refined("Email", Text, matching = "[^@\s]+@[^@\s]+\.[^@\s]+")  // something@domain.tld, no spaces
    refined("Token", Text, count = 32, alphabet = "hex digits")  // a secret: 128 bits (`a random @Token`)
}
