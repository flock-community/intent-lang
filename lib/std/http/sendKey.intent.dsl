layer(std.http.sendKey) {
    purpose("Every call a screen makes carries the user's API key in a header, and so does its event stream.")
    purpose("The service side is std.http.apiKey.")
    language(3)

    contract {
        param(key, Text, "the key; bind it to the screen's state (what the user signed in with)")
        param(keyHeader, Text, "the header the service reads the key from", default = "x-api-key")
    }

    beforeEveryCall {
        if("@key, trimmed, is not blank") {
            step("set header @keyHeader to @key, trimmed")
        }
        else {
            step("the call goes without that header (the service will refuse it)")
        }
        step("the method, path, query, body and every other header stay as they are")
    }

    examplesWith {
        set(key, "k-ann-7f3a")
    }

    example("the key goes along") {
        request(GET, "/tickets/mine")
        see(header.`x-api-key`, "k-ann-7f3a")
        see(body.method, "GET")
        see(body.path, "/tickets/mine")
    }

    example("the event stream carries it too") {
        request(GET, "/events")
        see(header.`x-api-key`, "k-ann-7f3a")
    }

    example("the call is otherwise unchanged") {
        request(POST, "/tickets/4/comments", header(`content-type`, "application/json"), query(page, 2), body(text, "On it"))
        see(header.`content-type`, "application/json")
        see(header.`x-api-key`, "k-ann-7f3a")
        see(body.method, "POST")
        see(body.query.page, "2")
        see(body.body.text, "On it")
    }

    example("no key, no header") {
        given(key, "   ")
        request(GET, "/tickets/mine")
        see(header.`x-api-key`, absent)
    }

    example("a key is sent trimmed") {
        given(key, " k-sam-91bc ")
        request(GET, "/tickets/mine")
        see(header.`x-api-key`, "k-sam-91bc")
    }

    example("another header") {
        given(keyHeader, "x-desk-key")
        request(GET, "/tickets/mine")
        see(header.`x-desk-key`, "k-ann-7f3a")
        see(header.`x-api-key`, absent)
    }
}
