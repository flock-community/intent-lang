app("Wordle") {
    purpose("Guess the hidden five-letter word in six tries.")
    language(2)
    record("Guess") {
        has("word", Text)
        has("marks", Text)
    }

    state {
        has("game", Int, 1)
        has("guesses", List(Guess), listOf())
        has("draft", Text, "")
        has("message", Text, "")
    }

    derive {
        let("answer", "the @word at position (@game - 1) modulo 5 in the list APPLE, EERIE, LLAMA, CRANE, SPOON; @game 1 is APPLE")
        let("status", "Won when the last guess equals @answer; Lost when there are 6 @guesses and none equals @answer; otherwise Playing")
    }

    screen {
        text("title", "Game {game}")
        list("guesses", of = Guess) {
            text("word")
            text("marks")
        }
        field("draft", "Guess")
        button("guess", "Guess") {
            enabledWhen("@status is Playing")
        }
        text("message")
        text("result", is = "Won: 'Solved in {number of @guesses}', Lost: 'The word was {answer}'") {
            visibleWhen("@status is not Playing")
        }
        button("next", "Next game")
    }

    on(click, guess) {
        step("the @word is @draft, trimmed and in capitals")
        if("the @word is not exactly 5 letters from A to Z") {
            step("set @message to 'Five letters, please'")
            stop
        }
        if("the @word is already in @guesses") {
            step("set @message to 'Already tried'")
            stop
        }
        step("add a @Guess with that @word and its @marks to the end of @guesses")
        step("clear @draft and @message")
    }

    on(click, next) {
        step("increase @game by 1")
        step("clear @guesses, @draft and @message")
    }

    rules {
        rule("@marks has one character per letter of the @word: 'G' when @answer has the same letter in the same place, 'Y' when the letter is elsewhere in @answer and not yet accounted for, '.' otherwise.")
        rule("Accounting: first every G uses up its letter of @answer; then, from left to right, a letter gets Y only while @answer still has an unused copy of it, and that Y uses the copy up.")
    }

    example("marks with repeated letters") {
        type("paper", into = draft)
        click(guess)
        see(word, "PAPER", row = 1)
        see(marks, "YYGY.", row = 1)
        type("puppy", into = draft)
        click(guess)
        see(marks, "Y.G..", row = 2)
        see(draft, "")
        see(result, hidden)
    }

    example("winning") {
        type("apple", into = draft)
        click(guess)
        see(marks, "GGGGG", row = 1)
        see(result, "Solved in 1")
        see(guess, disabled)
    }

    example("invalid and repeated guesses") {
        type("app", into = draft)
        click(guess)
        see(message, "Five letters, please")
        see(guesses, rows = 0)
        see(draft, "app")
        type("ap1le", into = draft)
        click(guess)
        see(message, "Five letters, please")
        type(" plane ", into = draft)
        click(guess)
        see(message, "")
        see(guesses, rows = 1)
        type("PLANE", into = draft)
        click(guess)
        see(message, "Already tried")
        see(guesses, rows = 1)
    }

    example("losing and the next game") {
        type("hello", into = draft)
        click(guess)
        type("world", into = draft)
        click(guess)
        type("about", into = draft)
        click(guess)
        type("lemon", into = draft)
        click(guess)
        type("mango", into = draft)
        click(guess)
        see(result, hidden)
        type("grape", into = draft)
        click(guess)
        see(result, "The word was APPLE")
        see(guess, disabled)
        click(next)
        see(title, "Game 2")
        see(guesses, rows = 0)
        see(guess, enabled)
        type("ember", into = draft)
        click(guess)
        see(marks, "G..YY", row = 1)
    }
}
