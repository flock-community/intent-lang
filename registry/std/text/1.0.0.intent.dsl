bundle("std.text") {
    purpose("Common kinds of text, each with one precise rule.")
    language(2)

    refined("Email", Text, matching = "[^@\s]+@[^@\s]+\.[^@\s]+")  // something@domain.tld, no spaces
}
