layer(std.http.cors) {
    purpose("Lets web pages on other origins call the API: only the origins you allow, with the methods and headers you allow.")
    purpose("Pages served from the API's own origin need none of this.")
    language(2)

    contract {
        param(origins, List(Text), "origins that may call, exactly as browsers send them (\"https://desk.example\"); empty: any origin", default = listOf())
        param(headers, List(Text), "request headers a page may send", default = "content-type")
        param(maxAge, Int, "seconds a browser may remember a preflight's answer", default = 600)
    }

    beforeEveryRequest {
        step("a header whose value is blank counts as absent, here and in after every answer")
        step("each request is judged by its own method and header values only")
        step("an origin is allowed when @origins is empty, or when @origins contains it exactly")
        step("a request is a preflight when its method is OPTIONS and it has both an origin header and an access-control-request-method header")
        if("it is a preflight from an origin that is not allowed") {
            answer("403 'Origin not allowed'")
        }
        elseIf("it is a preflight from an allowed origin") {
            answer("204 without a body, with header access-control-allow-methods = 'GET, POST, PUT, PATCH, DELETE', header access-control-allow-headers = the @headers joined by ', ', and header access-control-max-age = @maxAge")
        }
        step("every other request passes on")
    }

    afterEveryAnswer {
        if("the request has an origin header and that origin is allowed") {
            step("set header access-control-allow-origin to that origin, and header vary to 'origin'")
        }
        else {
            step("the answer is unchanged: without them, the browser does not hand the answer to the page")
        }
    }

    examplesWith {
        set(origins, "https://desk.example", "https://admin.desk.example")
        set(headers, "content-type", "x-api-key")
    }

    example("a preflight from an allowed origin") {
        request(OPTIONS, "/tickets", header(origin, "https://desk.example"), header(`access-control-request-method`, "POST"))
        see(status, 204)
        see(header.`access-control-allow-origin`, "https://desk.example")
        see(header.`access-control-allow-methods`, "GET, POST, PUT, PATCH, DELETE")
        see(header.`access-control-allow-headers`, "content-type, x-api-key")
        see(header.`access-control-max-age`, "600")
        see(header.vary, "origin")
        see(body.reached, absent)
    }

    example("a preflight from another origin") {
        request(OPTIONS, "/tickets", header(origin, "https://evil.example"), header(`access-control-request-method`, "DELETE"))
        see(status, 403)
        see(body.error, "Origin not allowed")
        see(header.`access-control-allow-origin`, absent)
    }

    example("a request from an allowed origin reaches the app, and the page may read the answer") {
        request(GET, "/tickets", header(origin, "https://admin.desk.example"))
        see(status, 200)
        see(body.reached, true)
        see(header.`access-control-allow-origin`, "https://admin.desk.example")
        see(header.vary, "origin")
    }

    example("a request from another origin reaches the app, but the page may not read the answer") {
        request(POST, "/tickets", header(origin, "https://evil.example"))
        see(status, 200)
        see(header.`access-control-allow-origin`, absent)
    }

    example("a request without an origin (not from a browser page) is left alone") {
        request(GET, "/tickets")
        see(status, 200)
        see(body.reached, true)
        see(header.`access-control-allow-origin`, absent)
        see(header.vary, absent)
    }

    example("OPTIONS without a requested method is not a preflight") {
        request(OPTIONS, "/tickets", header(origin, "https://desk.example"))
        see(body.reached, true)
        request(OPTIONS, "/tickets", header(origin, "https://evil.example"), header(`access-control-request-method`, "  "))
        see(status, 200)
        see(body.reached, true)
    }

    example("a blank origin is no origin") {
        request(GET, "/tickets", header(origin, ""))
        see(status, 200)
        see(header.`access-control-allow-origin`, absent)
        see(header.vary, absent)
    }
}
