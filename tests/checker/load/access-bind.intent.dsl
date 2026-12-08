app(AccessBindings) {
    purpose("What an access block binds: the key layer's `public` said once, the grants, the homes a rule follows.")
    language(3)

    profile(api)

    contract {
        endpoint(health, GET, "/health", "health")

        endpoint(takeTicket, POST, "/tickets/{id}/take", "take ticket") {
            path(id, ref(Ticket, in = tickets))
        }
    }

    behind(auth, std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-ann-1", "Ann")
        }
        set(public, "/health")  // expect: ACCESS
    }

    choice(Role, Agent, Lead)
    choice(Colour, Red, Blue)

    record(Badge) {
        has(holder, Text)
        has(role, Role)
        has(colour, Colour)
    }

    record(Team) {
        has(id, Int)
        has(members, List(Text), listOf())
    }

    record(Ticket) {
        has(id, Int)
        has(team, ref(Team))
    }

    state {
        has(badges, List(Badge), listOf())
        has(teams, List(Team), listOf())
        has(oldTeams, List(Team), listOf())
        has(tickets, List(Ticket), listOf())
    }

    access {
        roles(badges)  // expect: ACCESS
        rule("anyone, without a key, may call @health")
        rule("an @Agent may call @takeTicket when the @caller is in that ticket's @team's @members")  // expect: HOME
    }

    endpoint(health) {
        answer("200 with 'ok'")
    }

    endpoint(takeTicket) {
        answer("204")
    }

    example("health") {
        call(health)
        see(health.status, 200)
    }
}
