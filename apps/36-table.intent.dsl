app("Table") {
    purpose("Roll two dice, deal five cards from a shuffled deck, or draw one card at random.")
    language(2)

    refined("Die", Int, min = 1, max = 6)

    choice("Suit", Hearts, Diamonds, Clubs, Spades)

    record("Card") {
        has("name", Text)
        has("suit", Suit)
    }

    state {
        has("first", Die, 1)
        has("second", Die, 1)
        has("rolled", Bool, false)
        has("deck", List(Card)) {
            columns(name, suit)
            row("Ace of Hearts", Hearts)
            row("Two of Hearts", Hearts)
            row("Three of Hearts", Hearts)
            row("Four of Hearts", Hearts)
            row("Five of Hearts", Hearts)
            row("Six of Hearts", Hearts)
            row("Seven of Hearts", Hearts)
            row("Eight of Hearts", Hearts)
            row("Nine of Hearts", Hearts)
            row("Ten of Hearts", Hearts)
            row("Jack of Hearts", Hearts)
            row("Queen of Hearts", Hearts)
            row("King of Hearts", Hearts)
            row("Ace of Diamonds", Diamonds)
            row("Two of Diamonds", Diamonds)
            row("Three of Diamonds", Diamonds)
            row("Four of Diamonds", Diamonds)
            row("Five of Diamonds", Diamonds)
            row("Six of Diamonds", Diamonds)
            row("Seven of Diamonds", Diamonds)
            row("Eight of Diamonds", Diamonds)
            row("Nine of Diamonds", Diamonds)
            row("Ten of Diamonds", Diamonds)
            row("Jack of Diamonds", Diamonds)
            row("Queen of Diamonds", Diamonds)
            row("King of Diamonds", Diamonds)
            row("Ace of Clubs", Clubs)
            row("Two of Clubs", Clubs)
            row("Three of Clubs", Clubs)
            row("Four of Clubs", Clubs)
            row("Five of Clubs", Clubs)
            row("Six of Clubs", Clubs)
            row("Seven of Clubs", Clubs)
            row("Eight of Clubs", Clubs)
            row("Nine of Clubs", Clubs)
            row("Ten of Clubs", Clubs)
            row("Jack of Clubs", Clubs)
            row("Queen of Clubs", Clubs)
            row("King of Clubs", Clubs)
            row("Ace of Spades", Spades)
            row("Two of Spades", Spades)
            row("Three of Spades", Spades)
            row("Four of Spades", Spades)
            row("Five of Spades", Spades)
            row("Six of Spades", Spades)
            row("Seven of Spades", Spades)
            row("Eight of Spades", Spades)
            row("Nine of Spades", Spades)
            row("Ten of Spades", Spades)
            row("Jack of Spades", Spades)
            row("Queen of Spades", Spades)
            row("King of Spades", Spades)
        }
        has("hand", List(Card), listOf())
        has("drawn", Maybe(Card), nothing)
    }

    derive {
        let("total", Int, "@first plus @second")
    }

    screen {
        button("roll", "Roll")
        text("dice", "{first} and {second}") {
            visibleWhen("@rolled")
        }
        text("total", "{total}") {
            visibleWhen("@rolled")
        }
        button("deal", "Deal")
        list("hand", of = Card) {
            text("name")
        }
        button("draw", "Draw a card")
        text("card", "{the @name of @drawn}") {
            visibleWhen("there is a @drawn")
        }
    }

    // Two dice are two draws: two values.
    on(click, roll) {
        step("set @first to a random @Die")
        step("set @second to a random @Die")
        step("set @rolled to true")
    }

    on(click, deal) {
        step("set @hand to the first 5 of @deck shuffled")
    }

    on(click, draw) {
        step("set @drawn to a random one of @deck")
    }

    always {
        see(total, atLeast(2))
        see(total, atMost(12))
        see(hand, rows = atMost(5))
        rule("no two @hand have the same @name")
    }

    example("a double six") {
        steerRandom(Die, 6, 6)
        click(roll)
        see(dice, "6 and 6")
        see(total, 12)
    }

    example("the dice are drawn in the order the steps say") {
        steerRandom(Die, 2, 5)
        click(roll)
        see(dice, "2 and 5")
        see(total, 7)
    }

    example("dealing from an unshuffled deck gives the top five") {
        steerRandom(shuffle, keeps)
        click(deal)
        see(hand, rows = 5)
        see(name, "Ace of Hearts", row = 1)
        see(name, "Five of Hearts", row = 5)
    }

    example("a reversed deck deals from the bottom") {
        steerRandom(shuffle, reverses)
        click(deal)
        see(name, "King of Spades", row = 1)
        see(name, "Nine of Spades", row = 5)
    }

    example("drawing the third card") {
        steerRandom(pick, 3)
        click(draw)
        see(card, "Three of Hearts")
    }

    example("any roll is two dice") {
        click(roll)
        see(total, atLeast(2))
        see(total, atMost(12))
        click(deal)
        see(hand, rows = 5)
    }
}
