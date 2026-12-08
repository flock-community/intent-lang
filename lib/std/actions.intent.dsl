layer(std.actions) {
    purpose("External calls go out only when a standing permission covers them; with none the call waits for approval, and while the emergency stop is on, none goes out.")
    purpose("A rejection is about the calls waiting when it is given: they are dropped, and a later call waits for approval again.")
    purpose("The harness gates the calls with the bound permissions (docs/design/effects.md); this layer only carries them.")
    purpose("It is a brake in the screen, not access control: it holds an agent's calls until a person agrees, and cannot hold back a person, who controls the browser. Who may do what is decided by the service's access block.")
    language(3)

    record(Permission) {
        has(endpoint, Text)  // "pay.charge"
        has(count, Int)  // how many calls this permission lets through per period (a one-time grant: 1)
        has(per, Maybe(Int))  // the period in minutes (nothing: the count applies forever)
        has(upTo, Maybe(Int))  // the most each call may amount to, by the param the contract names in `effect external of @amount` (nothing: no limit)
        has(approver, Maybe(Text))  // who granted it (for four eyes)
    }

    contract {
        param(agree, List(Permission), "the standing permissions", default = listOf())
        param(rejected, List(Text), "one entry per rejection: it drops the calls to that endpoint waiting when it is added", default = listOf())
        param(stop, Bool, "the emergency stop: nothing external goes out while it is on", default = false)
        param(fourEyes, Bool, "a permission the requester granted themselves does not count", default = false)
        param(requester, Maybe(Text), "who is asking (for four eyes)", default = nothing)
    }

    beforeEveryCall {
        step("the request goes as it is: the harness decides whether the call goes out at all, holds it for approval, or drops it")
    }

    examplesWith {
        set(agree) {
            columns(endpoint, count, per, upTo, approver)
            row("pay.charge", 1, 60, nothing, "Sam")
        }
        set(rejected, listOf())
        set(stop, false)
        set(fourEyes, false)
        set(requester, nothing)
    }

    example("the call itself is unchanged") {
        request(POST, "/charges", body(amount, 12500), body(description, "Yoga"))
        see(body.method, "POST")
        see(body.path, "/charges")
        see(body.body.amount, 12500)
    }
}
