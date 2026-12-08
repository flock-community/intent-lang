app(MembersApi) {
    purpose("Anyone can sign up and gets an API key; with it they can see who they are.")
    purpose("Keys belong to the members who signed up, and survive a restart.")
    language(3)

    profile(api)
    import(std.text)

    contract {
        endpoint(signup, POST, "/signup", "signs a person up under a name nobody has, and gives them their API key") {
            body(name, Text)
            answers(201, Member)
            answers(400, Problem)
            answers(409, Problem)
        }

        endpoint(me, GET, "/me", "the name of the caller") {
            answers(200, Text)
            answers(401, Problem)
        }
    }

    behind(auth, std.http.apiKey) {
        set(keys, apiKeys)
    }

    // Anyone may sign up; seeing who you are takes a key.
    access {
        rule("anyone, without a key, may call @signup")
        rule("any caller may call @me")
    }

    record(Member) {
        has(name, Text)
        has(apiKey, Text)
    }

    state {
        stored(apiKeys, List(ApiKey)) {
            columns(secret, owner)
            row("k-admin-0001", "Admin")
        }
    }

    endpoint(signup) {
        if("@name, trimmed, is blank") {
            answer("400 'Name is required'")
        }
        if("some @ApiKey in @apiKeys has @name trimmed as its @owner") {
            answer("409 'That name is taken'")
        }
        step("add an @ApiKey to the end of @apiKeys with @secret = a random @Token and @owner = @name trimmed")
        answer("201 with a @Member with @name = @name trimmed and @apiKey = the @secret of the new api key")
    }

    endpoint(me) {
        answer("200 with @caller")
    }

    example("signing up gives a key that works at once") {
        steerRandom(Token, "0123456789abcdef0123456789abcdef")
        call(signup, name = " Ann ")
        see(signup.status, 201)
        see(signup.body.name, "Ann")
        see(signup.body.apiKey, "0123456789abcdef0123456789abcdef")
        call(me, header(`x-api-key`, "0123456789abcdef0123456789abcdef"))
        see(me.status, 200)
        see(me.body, "Ann")
    }

    example("a name is taken once") {
        call(signup, name = "Ann")
        call(signup, name = "Ann")
        see(signup.status, 409)
        see(signup.body.error, "That name is taken")
        call(signup, name = "  ")
        see(signup.status, 400)
    }

    example("only signing up is open") {
        call(me)
        see(me.status, 401)
        call(me, header(`x-api-key`, "k-admin-0001"))
        see(me.body, "Admin")
    }

    example("keys survive a restart") {
        steerRandom(Token, "fedcba9876543210fedcba9876543210")
        call(signup, name = "Sam")
        restart
        call(me, header(`x-api-key`, "fedcba9876543210fedcba9876543210"))
        see(me.body, "Sam")
    }
}
