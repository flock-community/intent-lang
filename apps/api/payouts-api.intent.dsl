app(PayoutsApi) {
    purpose("Clerks request payouts to suppliers. A small payout is paid at once; a larger one waits until an approver who did not request it approves it.")
    purpose("A clerk is never also an approver (separation of duty), and a role that is granted or revoked counts from the next request on.")
    language(3)

    profile(api)

    contract {
        endpoint(requestPayout, POST, "/payouts", "asks for a payout; a small one is paid at once, a larger one waits for approval") {
            body(payee, Text)
            body(amount, Int)
            answers(201, Payout)
            answers(400, Problem)
            answers(401, Problem)
            answers(403, Problem)
        }

        endpoint(listPayouts, GET, "/payouts", "the payouts, newest first") {
            answers(200, List(Payout))
            answers(401, Problem)
            answers(403, Problem)
        }

        endpoint(approvePayout, POST, "/payouts/{id}/approve", "approves a waiting payout, which pays it") {
            path(id, ref(Payout))
            answers(200, Payout)
            answers(401, Problem)
            answers(403, Problem)
            answers(404, Problem)
        }

        endpoint(grantRole, POST, "/grants", "gives a person a role; a clerk is never also an approver") {
            body(person, Text)
            body(role, Role)
            answers(201, Grant)
            answers(401, Problem)
            answers(403, Problem)
            answers(409, Problem)
        }

        endpoint(revokeRole, POST, "/grants/revoke", "takes a role away from a person") {
            body(person, Text)
            body(role, Role)
        }
    }

    behind(secure, std.http.secure)
    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-cy-4f1a", "Cy")
            row("k-dee-8b2c", "Dee")
            row("k-ava-3e9d", "Ava")
            row("k-lu-5c7e", "Lu")
            row("k-root-0d6f", "Root")
        }
    }

    choice(Role, Clerk, Approver, Lead, Admin)
    choice(PayoutStatus, Requested, Paid)

    record(Grant) {
        has(who, Text)
        has(role, Role)
    }

    record(Payout) {
        has(id, Int)
        has(payee, Text)
        has(amount, Int)  // in cents
        has(requester, Text)
        has(approver, Maybe(Text))  // nothing for a payout paid at once, and while it waits
        has(status, PayoutStatus)
    }

    state {
        stored(grants, List(Grant)) {
            columns(who, role)
            row("Cy", Clerk)
            row("Dee", Clerk)
            row("Ava", Approver)
            row("Lu", Lead)
            row("Root", Admin)
        }
        stored(payouts, List(Payout), listOf())
        stored(approvalLimit, Int, 50000)  // up to 500.00 a payout is paid at once
    }

    derive {
        let(nextId, Int, "the highest @id in @payouts + 1, or 1 when there is none")
    }

    access {
        roles(grants)
        rule("a @Clerk or a @Lead may call @requestPayout when @amount is at most 1000000: 'A payout above 10000.00 is not requested here'")
        rule("a @Clerk, an @Approver or a @Lead may call @listPayouts")
        rule("an @Approver or a @Lead may call @approvePayout")
        rule("no one may call @approvePayout when that payout's @requester is the @caller: 'A second person must approve'")
        rule("no one may call @approvePayout when that payout's @status is not @Requested: 'This payout is not waiting for approval'")
        rule("an @Admin may call @grantRole and @revokeRole")
    }

    endpoint(requestPayout) {
        if("@payee, trimmed, is blank") {
            answer("400 'Payee is required'")
        }
        if("@amount is below 1") {
            answer("400 'Amount must be at least 1 cent'")
        }
        step("add a @Payout to the end of @payouts with @id = @nextId, @payee = @payee trimmed, the given @amount, @requester = the @caller, @approver = nothing and @status @Requested")
        if("@amount is at most @approvalLimit") {
            step("set the new payout's @status to @Paid")  // a small payout needs no second person
        }
        answer("201 with the new payout")
    }

    endpoint(listPayouts) {
        answer("200 with the @payouts sorted by @id, highest first")
    }

    endpoint(approvePayout) {
        if("that payout does not exist") {
            answer("404 'No such payout'")
        }
        step("set its @status to @Paid")
        step("set its @approver to the @caller")
        answer("200 with the payout")
    }

    endpoint(grantRole) {
        if("there is a grant in @grants whose @who is @person and whose @role is @role") {
            answer("409 'Already granted'")
        }
        if("@role is @Approver and there is a grant in @grants whose @who is @person and whose @role is @Clerk") {
            answer("409 'A clerk cannot also approve'")
        }
        if("@role is @Clerk and there is a grant in @grants whose @who is @person and whose @role is @Approver") {
            answer("409 'An approver cannot also be a clerk'")
        }
        step("add a @Grant to the end of @grants with @who = @person and @role = @role")
        answer("201 with the new grant")
    }

    endpoint(revokeRole) {
        if("there is no grant in @grants whose @who is @person and whose @role is @role") {
            answer("404 'No such grant'")
        }
        step("remove every grant from @grants whose @who is @person and whose @role is @role")
        answer("204")
    }

    always {
        rule("no @Payout in @payouts whose @amount is above @approvalLimit is @Paid while its @approver is nothing")
        rule("every @Payout in @payouts whose @approver is not nothing has an @approver that is not its @requester")
        rule("no two @grants have the same @who with one @Clerk and the other @Approver")
    }

    example("a small payout is paid at once") {
        call(requestPayout, as("Cy"), payee = " Acme ", amount = 20000)
        see(requestPayout.status, 201)
        see(requestPayout.body.payee, "Acme")
        see(requestPayout.body.status, "Paid")
        see(requestPayout.body.requester, "Cy")
    }

    example("a larger payout waits for a second person") {
        call(requestPayout, as("Cy"), payee = "Globex", amount = 90000)
        see(requestPayout.body.status, "Requested")
        call(approvePayout, as("Dee"), id = 1)
        see(approvePayout.status, 403)
        see(approvePayout.body.error, "Not allowed")
        call(approvePayout, as("Ava"), id = 1)
        see(approvePayout.status, 200)
        see(approvePayout.body.status, "Paid")
        see(approvePayout.body.approver, "Ava")
        call(approvePayout, as("Ava"), id = 1)
        see(approvePayout.status, 403)
        see(approvePayout.body.error, "This payout is not waiting for approval")
    }

    example("a lead may request and approve, never their own") {
        call(requestPayout, as("Lu"), payee = "Initech", amount = 70000)
        call(approvePayout, as("Lu"), id = 1)
        see(approvePayout.status, 403)
        see(approvePayout.body.error, "A second person must approve")
        call(requestPayout, as("Cy"), payee = "Hooli", amount = 80000)
        call(approvePayout, as("Lu"), id = 2)
        see(approvePayout.status, 200)
        see(approvePayout.body.approver, "Lu")
        see(`audit[2]`.rules, "[\"apps/api/payouts-api.intent.dsl:98\"]")
    }

    example("above the limit a payout is not requested here") {
        call(requestPayout, as("Cy"), payee = "Umbrella", amount = 2000000)
        see(requestPayout.status, 403)
        see(requestPayout.body.error, "A payout above 10000.00 is not requested here")
        call(requestPayout, as("Cy"), payee = "Umbrella", amount = 1000000)
        see(requestPayout.status, 201)
        call(listPayouts, as("Ava"))
        see(listPayouts.body, rows = 1)
        call(listPayouts, as("Root"))
        see(listPayouts.status, 403)
    }

    example("a role counts from the next request on") {
        call(revokeRole, as("Root"), person = "Dee", role = Clerk)
        see(revokeRole.status, 204)
        call(requestPayout, as("Dee"), payee = "Acme", amount = 100)
        see(requestPayout.status, 403)
        call(grantRole, as("Root"), person = "Dee", role = Clerk)
        see(grantRole.status, 201)
        call(requestPayout, as("Dee"), payee = "Acme", amount = 100)
        see(requestPayout.status, 201)
        call(grantRole, as("Cy"), person = "Cy", role = Approver)
        see(grantRole.status, 403)
    }

    example("a clerk is never an approver") {
        call(grantRole, as("Root"), person = "Cy", role = Approver)
        see(grantRole.status, 409)
        see(grantRole.body.error, "A clerk cannot also approve")
        call(grantRole, as("Root"), person = "Ava", role = Clerk)
        see(grantRole.status, 409)
        see(grantRole.body.error, "An approver cannot also be a clerk")
        call(grantRole, as("Root"), person = "Cy", role = Clerk)
        see(grantRole.status, 409)
        see(grantRole.body.error, "Already granted")
        call(revokeRole, as("Root"), person = "Cy", role = Approver)
        see(revokeRole.status, 404)
    }

    example("what a payout needs, and who may ask") {
        call(requestPayout, as("Cy"), payee = "  ", amount = 100)
        see(requestPayout.status, 400)
        see(requestPayout.body.error, "Payee is required")
        call(requestPayout, as("Cy"), payee = "Acme", amount = 0)
        see(requestPayout.status, 400)
        call(requestPayout, payee = "Acme", amount = 100)
        see(requestPayout.status, 401)
        call(approvePayout, as("Ava"), id = 7)
        see(approvePayout.status, 404)
    }
}
