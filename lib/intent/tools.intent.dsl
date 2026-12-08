platform(intent.tools) {
    purpose("The Intent toolchain for services about specs, such as a registry: check a spec and compute what publishing it would record.")
    language(2)

    record(Checked) {
        has(ok, Bool)  // it passes the checker
        has(problems, List(Text))  // the checker's errors, as "line: message"
        has(kind, Text)  // "app", "bundle", "contract", "layer" or "platform"; "" when it does not say
        has(name, Text)
        has(api, List(Text))  // its public names, as `intent publish` computes them
        has(examples, List(Text))  // a fingerprint per example: behaviour is part of a version
        has(sha, Text)  // the digest `intent publish` and intent.lock record
    }

    operation(check, "a spec without imports; one with imports is not ok, with that as its problem") {
        param(source, Text)
        returns(Checked)
    }

    example("a spec that checks") {
        call(check, source = "app(Tiny) {\n    purpose(\"One button.\")\n    language(2)\n\n    state {\n        has(count, Int, 0)\n    }\n\n    screen {\n        text(count)\n        button(up, \"+\")\n    }\n\n    on(click, up) {\n        step(\"increase @count by 1\")\n    }\n\n    example(\"up\") {\n        click(up)\n        see(count, 1)\n    }\n}\n")
        see(check.ok, true)
        see(check.kind, "app")
        see(check.name, "Tiny")
        see(check.problems, rows = 0)
        see(check.examples, rows = 1)
    }

    example("a spec that does not") {
        call(check, source = "app(Broken) {\n    purpose(\"No screen.\")\n    language(2)\n}\n")
        see(check.ok, false)
        see(check.problems, rows = 1)
    }

    example("a spec that imports") {
        call(check, source = "bundle(my.things) {\n    purpose(\"Things.\")\n    language(2)\n    import(std.list)\n}\n")
        see(check.ok, false)
        see(check.kind, "bundle")
        see(check.problems, rows = 1)
    }
}
