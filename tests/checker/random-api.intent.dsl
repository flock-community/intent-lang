app(RandomApiChecks) {
    purpose("Draws in an api: a secret is kept and answered once; a short code taken as input can be guessed.")
    language(2)

    profile(api)

    contract {
        endpoint(signup, POST, "/signup", "signup") {
            body(owner, Text)
            answers(201, Key)
        }

        endpoint(keep, POST, "/keep", "keep") {
            body(owner, Text)
            answers(201, Key)
        }

        endpoint(deposit, POST, "/parcels", "deposit") {
            answers(201, Parcel)
        }

        endpoint(pickup, POST, "/parcels/{id}/pickup", "pickup") {
            path(id, Int)
            body(pin, Pin)  // expect: GUESSABLE
            body(nonce, Nonce)  // expect-not: GUESSABLE
        }
    }

    refined(Pin, Text, count = 6, alphabet = "digits")
    refined(Token, Text, count = 32, alphabet = "hex digits")
    refined(Nonce, Text, count = 22, alphabet = "letters and digits")

    record(Key) {
        key(secret, Token)
        has(owner, Text)
    }

    record(Parcel) {
        key(id, Int)
        has(pin, Pin)
    }

    state {
        has(keys, List(Key), listOf())
        has(parcels, List(Parcel), listOf())
    }

    endpoint(signup) {
        step("add a @Key to the end of @keys with @secret = a random @Token and @owner = @owner")
        answer("201 with a @Key with @secret = a random @Token and @owner = @owner")  // expect: REDRAW
    }

    endpoint(keep) {
        step("add a @Key to the end of @keys with @secret = a random @Token and @owner = @owner")
        answer("201 with the new key")  // expect-not: REDRAW
    }

    endpoint(deposit) {
        step("add a @Parcel to the end of @parcels with @id = the number of @parcels plus 1 and @pin = a random @Pin")
        answer("201 with the new parcel")
    }

    endpoint(pickup) {
        answer("204")
    }

    every(1h) {
        forEach(outer, in = parcels) {
            step("add a @Key to the end of @keys with @secret = a random @Token and @owner = 'outer'")  // expect-not: NOT_YET
            forEach(inner, in = parcels) {
                step("add a @Key to the end of @keys with @secret = a random @Token and @owner = 'inner'")  // expect: NOT_YET
            }
        }
    }

    example("a key") {
        steerRandom(Token, "0123456789abcdef0123456789abcdef")
        call(signup, owner = "Ann")
        see(signup.status, 201)
        call(keep, owner = "Bob")
        see(keep.body.secret, "0123456789abcdef0123456789abcdef")
        call(deposit)
        see(deposit.body.pin, "123456")  // expect: UNSTEERED
        call(pickup, id = 1, pin = "123456", nonce = "abcdefghijklmnopqrstuv")
        see(pickup.status, 204)
    }
}
