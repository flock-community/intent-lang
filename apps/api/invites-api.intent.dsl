app(InvitesApi) {
    purpose("A team owner invites people with a code they can read over the phone. A code works once, and no two invitations share one.")
    language(2)

    profile(api)

    contract {
        endpoint(invite, POST, "/invites", "invites an email address, with a code that no other invitation has") {
            body(email, Text)
            answers(201, Invite)
            answers(400, Problem)
            answers(503, Problem)
        }

        endpoint(accept, POST, "/invites/{code}/accept", "accepts an invitation by its code, once") {
            path(code, InviteCode)
            answers(200, Invite)
            answers(404, Problem)
            answers(409, Problem)
        }
    }

    // 8 of Crockford's 32 (no I, L, O or U): 40 bits. People type it back forgivingly (lower case, o for 0).
    refined(InviteCode, Text, count = 8, alphabet = "unambiguous letters and digits")

    record(Invite) {
        key(code, InviteCode)
        has(email, Text)
        has(used, Bool, false)
    }

    state {
        stored(invites, List(Invite), listOf())
    }

    derive {
        let(freeCode, "a random @InviteCode not among the @code of @invites")
    }

    endpoint(invite) {
        if("@email, trimmed, is blank") {
            answer("400 'An email is required'")
        }
        if("there is no @freeCode") {
            answer("503 'No invitation code is free'")
        }
        step("add an @Invite to the end of @invites with @code = @freeCode and @email = @email trimmed")
        answer("201 with the new invite")
    }

    endpoint(accept) {
        if("there is no invite in @invites whose @code is @path.code") {
            answer("404 'No such invitation'")
        }
        if("that invite's @used is true") {
            answer("409 'This invitation was used already'")
        }
        step("set the @used of that invite to true")
        answer("200 with that invite")
    }

    always {
        rule("no two @invites have the same @code")
        rule("an @Invite's @used only changes from false to true")
        rule("an @Invite is never removed")
    }

    example("a code is read forgivingly") {
        steerRandom(InviteCode, "K7MQ0R1Z")
        call(invite, email = "ann@example.com")
        see(invite.status, 201)
        see(invite.body.code, "K7MQ0R1Z")
        see(invite.body.used, false)
        call(accept, code = "k7mq-or1z")
        see(accept.status, 200)
        see(accept.body.email, "ann@example.com")
        see(accept.body.used, true)
    }

    example("a code works once") {
        steerRandom(InviteCode, "K7MQ0R1Z")
        call(invite, email = " ann@example.com ")
        see(invite.body.email, "ann@example.com")
        call(accept, code = "K7MQ0R1Z")
        see(accept.status, 200)
        call(accept, code = "K7MQ0R1Z")
        see(accept.status, 409)
        see(accept.body.error, "This invitation was used already")
    }

    example("two invitations never share a code") {
        steerRandom(InviteCode, "K7MQ0R1Z", "K7MQ0R1Z", "AB12CD34")
        call(invite, email = "ann@example.com")
        see(invite.body.code, "K7MQ0R1Z")
        call(invite, email = "bob@example.com")
        see(invite.body.code, "AB12CD34")
    }

    example("an unknown code, and a text that is no code") {
        call(accept, code = "ZZZZZZZZ")
        see(accept.status, 404)
        see(accept.body.error, "No such invitation")
        call(accept, code = "UUUUUUUU")
        see(accept.status, 400)
        see(accept.body.error, "code must be a valid InviteCode")
        call(invite, email = "  ")
        see(invite.status, 400)
        see(invite.body.error, "An email is required")
    }

    example("a drawn code works without steering") {
        call(invite, email = "ann@example.com")
        see(invite.status, 201)
        call(accept, code = invite.body.code)
        see(accept.status, 200)
    }

    example("invitations survive a restart") {
        steerRandom(InviteCode, "AB12CD34")
        call(invite, email = "ann@example.com")
        restart
        call(accept, code = "ab12cd34")
        see(accept.status, 200)
    }
}
