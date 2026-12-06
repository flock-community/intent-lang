profile(api) {
    purpose("HTTP services: what clients send, and what they get back.")

    element(endpoint, "a route: a method and a path; its steps say what happens to the state and what is answered") {
        shows(status, Int)
        shows(body, Json)
        verb(call, "a client sends a request; the step is `call(x, a = 1, b = \"…\")`")
    }
}
