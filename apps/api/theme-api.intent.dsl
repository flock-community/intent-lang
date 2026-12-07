app("ThemeApi") {
    purpose("Keeps a theme: a colour per role name.")
    language(2)

    implements(prefs.themeApi)

    state {
        stored("colors", Map(Color), recordOf())
    }

    endpoint("theme") {
        answer("200 with @colors")
    }

    endpoint("paint") {
        step("set the colour for @role in @colors to the given @color")
        answer("200 with @colors")
    }

    example("a bad colour changes nothing") {
        call(paint, role = "primary", color = "blue")
        see(paint.status, 400)
        see(paint.body.error, "color must be a valid Color")
        call(theme)
        see(theme.body, recordOf())
    }

    example("a role painted twice keeps the last colour") {
        call(paint, role = "primary", color = "#111111")
        call(paint, role = "primary", color = "#222222")
        call(theme)
        see(theme.body.primary, "#222222")
    }
}
