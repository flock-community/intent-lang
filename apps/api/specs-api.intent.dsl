app(SpecsApi) {
    purpose("Keeps specs that pass the Intent checker; what it records about each is computed here, never taken from the sender.")
    language(2)

    profile(api)

    import(std.crypto)
    import(intent.tools)

    contract {
        endpoint(submit, POST, "/specs", "checks a spec and keeps its entry, in place of an earlier one of that name; a spec that does not pass is refused with its problems") {
            body(source, Text)
            answers(201, Entry)
            answers(422, Refusal)
        }

        endpoint(get, GET, "/specs/{name}", "the entry of a spec, by its name") {
            path(name, Text)
            answers(200, Entry)
            answers(404, Problem)
        }
    }

    record(Entry) {
        has(name, Text)
        has(kind, Text)
        has(digest, Text)  // the SHA-256 of the source
        has(sha, Text)  // the digest intent publish records
        has(names, Int)  // how many public names it has
        has(examples, Int)
    }

    record(Refusal) {
        has(error, Text)
        has(problems, List(Text))
    }

    state {
        stored(entries, List(Entry), listOf())
    }

    endpoint(submit) {
        if("the @check of the given @source is not @ok") {
            answer("422 with a @Refusal with @error = 'The spec does not pass the checker' and @problems = the @problems of that result")
        }
        if("an @Entry in @entries has the @name of that result as its @name") {
            step("remove that entry from @entries")
        }
        step("add an @Entry to the end of @entries with @name, @kind and @sha from that result, @digest = the @sha256 of the given @source, @names = the number of its @api and @examples = the number of its @examples")
        answer("201 with the new entry")
    }

    endpoint(get) {
        if("no entry in @entries has that @name") {
            answer("404 'No such spec'")
        }
        answer("200 with that entry")
    }

    example("a spec that checks is kept, with what was computed, never what was sent") {
        call(submit, source = "app(Tiny) {\n    purpose(\"One button.\")\n    language(2)\n\n    state {\n        has(count, Int, 0)\n    }\n\n    screen {\n        text(count)\n        button(up, \"+\")\n    }\n\n    on(click, up) {\n        step(\"increase @count by 1\")\n    }\n\n    example(\"up\") {\n        click(up)\n        see(count, 1)\n    }\n}\n")
        see(submit.status, 201)
        see(submit.body.name, "Tiny")
        see(submit.body.kind, "app")
        see(submit.body.examples, 1)
        see(submit.body.digest, "47c237011a69b11118cd70995118cb906bd1928d6d1cb4cbaee1939f8999b7e9")
        call(get, name = "Tiny")
        see(get.status, 200)
    }

    example("a spec that does not check is refused") {
        call(submit, source = "app(Broken) {\n    purpose(\"No screen.\")\n    language(2)\n}\n")
        see(submit.status, 422)
        see(submit.body.error, "The spec does not pass the checker")
        see(submit.body.problems, rows = 1)
        call(get, name = "Broken")
        see(get.status, 404)
    }
}
