layer("std.http.secure") {
    purpose("Safe headers for a JSON API: answers are not sniffed, framed, cached, or leak where a request came from.")
    language(2)

    afterEveryAnswer {
        step("set header x-content-type-options to 'nosniff'")
        step("set header x-frame-options to 'DENY'")
        step("set header referrer-policy to 'no-referrer'")
        step("set header cache-control to 'no-store'")
        step("set header content-security-policy to \"default-src 'none'; frame-ancestors 'none'\"")
        step("every other header, the status and the body stay as they are")
    }

    example("every answer gets the headers") {
        request(GET, "/tickets")
        see(status, 200)
        see(body.reached, true)
        see(header.`x-content-type-options`, "nosniff")
        see(header.`x-frame-options`, "DENY")
        see(header.`referrer-policy`, "no-referrer")
        see(header.`cache-control`, "no-store")
        see(header.`content-security-policy`, "default-src 'none'; frame-ancestors 'none'")
    }
}
