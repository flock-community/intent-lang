app("WordCount") {
    purpose("Count the words in a piece of text.")
    language(2)

    state {
        has("text", Text, "")
    }

    screen {
        field("text", "Text")
        text("words", "{number of words in text} words")
        text("longest", "Longest: {the longest word}") {
            visibleWhen("text has words")
        }
    }

    example("counting") {
        type("Hello big world", into = text)
        see(words, "3 words")
        see(longest, "Longest: Hello")
    }
}
