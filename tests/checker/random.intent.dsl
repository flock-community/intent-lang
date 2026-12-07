app("RandomChecks") {
    purpose("Random values: drawn from a type that lists its values, unique only when asked, steered in examples.")
    language(2)

    refined("Code", Text, count = 6, alphabet = "digits")
    refined("Invite", Text, count = 8, alphabet = "unambiguous letters and digits")
    refined("Token", Text, count = 32, alphabet = "letters and digits")
    refined("Bad", Text, count = 3, chars = "aab")  // expect: BAD_BINDING
    refined("Single", Text, count = 2, chars = "x")  // expect: BAD_BINDING
    refined("Email", Text, matching = "[^@]+@[^@]+")
    refined("Title", Text, minLength = 1, maxLength = 20)
    refined("Open", Int, min = 0)
    refined("Die", Int, min = 1, max = 6)
    refined("Price", Decimal, min = 0, max = 10)

    choice("Suit", Hearts, Diamonds, Clubs, Spades)

    record("Parcel") {
        key("code", Code)
        has("note", Text, "")
    }

    record("Card") {
        has("name", Text)
        has("suit", Suit)
    }

    record("Key") {
        key("secret", Token)
    }

    state {
        has("parcels", List(Parcel), listOf())
        has("keys", List(Key), listOf())
        has("pin", Code, "000000")
        has("mail", Text, "")
        has("n", Int, 0)
        has("die", Die, 1)
        has("dice", List(Die), listOf())
        has("used", List(Code), listOf())
        has("deck", List(Card)) {
            columns(name, suit)
            row("Ace of Hearts", Hearts)
            row("Two of Clubs", Clubs)
        }
        has("hand", List(Card), listOf())
        has("chosen", Maybe(Card), nothing)
        has("suit", Suit, Hearts)
        has("titles", List(Text), listOf())
        has("count", Decimal, 1.5)
        has("ok", Code, "12345")  // expect: BAD_BINDING
    }

    derive {
        let("lucky", "a random @Die")  // expect: RANDOM
    }

    screen {
        button("roll", "Roll")
        button("deal", "Deal")
        button("bad", "Bad")
        button("codes", "Codes")
        text("pin", "{pin}")
        text("shown", "{a random @Die}")  // expect: RANDOM
        list("hand", of = Card) {
            text("name")
        }
    }

    on(click, roll) {
        step("set @die to a random @Die")  // expect-not: RANDOM
        step("set @dice to 3 random @Die")  // expect-not: TYPE
        step("set @suit to a random @Suit")  // expect-not: TYPE
        step("set @pin to a random @Code")  // expect-not: COLLISION
    }

    on(click, deal) {
        step("set @hand to the first 2 of @deck shuffled")  // expect-not: TYPE
        step("set @chosen to a random one of @deck")  // expect-not: NOTHING
        step("set @hand to a random one of @deck")  // expect: TYPE
    }

    on(click, bad) {
        step("set @mail to a random @Email")  // expect: RANDOM
        step("set @n to a random @Open")  // expect: RANDOM
        step("set @count to a random @Price")  // expect: RANDOM
        step("set @mail to a random @Title")  // expect: RANDOM
        step("set @n to a random @Missing")  // expect: UNKNOWN_NAME
        step("set @pin to a random @Code not among @dice, or '000000' when there is none")  // expect: RANDOM
        step("set @pin to a random @Code not among @titles, or '000000' when there is none")  // expect-not: RANDOM
        step("set @hand to @suit shuffled")  // expect: RANDOM
        step("set @dice to 2.5 random @Die")  // expect: RANDOM
        step("set @die to a random number from 1 to 6")  // expect: RANDOM
        step("set @chosen to one of @deck at random")  // expect: RANDOM
        step("set @hand to the first 2 of @deck shuffled.")  // expect-not: RANDOM
        step("set @chosen to a random one of the @deck")  // expect-not: RANDOM
    }

    on(click, codes) {
        step("add a @Parcel to the end of @parcels with @code = a random @Code")  // expect: COLLISION
        step("add a @Parcel to the end of @parcels whose @code is a random @Code")  // expect: COLLISION
        step("set @pin to a random @Code not among @used")  // expect: NOTHING
        step("set @pin to a random @Code not among @used, or '000000' when there is none")  // expect-not: NOTHING
        step("add a @Key to the end of @keys with @secret = a random @Token")  // expect-not: COLLISION
        if("there is no @chosen") {
            stop
        }
        step("set @mail to the @name of @chosen")
    }

    always {
        rule("no two @parcels have the same @code")
    }

    example("a double six") {
        steerRandom(Die, 6, 6)  // expect-not: STEP
        click(roll)
        see(pin, "000000")
    }

    example("steering is checked") {
        steerRandom(Code, "12345")  // expect: TYPE
        steerRandom(Die, 7)  // expect: TYPE
        steerRandom(Suit, Spades)  // expect-not: STEP
        steerRandom(Invite, "K7MQ0R1Z")  // expect: STEP
        steerRandom(Nope, 1)  // expect: UNKNOWN_NAME
        steerRandom(shuffle, keeps)  // expect-not: STEP
        steerRandom(pick, 2)  // expect-not: STEP
        click(deal)
        see(pin, "000000")
    }
}
