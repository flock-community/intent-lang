app("Theme") {
    purpose("Paint a role of the theme a colour, and see the colours of the primary and accent roles.")
    language(2)

    uses(prefs.themeApi, as = themes, only = listOf(theme, paint)) {
        testedWith("apps/api/theme-api.intent.dsl")
    }

    state {
        has("colors", Map(Color), recordOf())
        has("role", Text, "")
        has("color", Text, "")
        has("problem", Text, "")
    }

    screen {
        field("role", "Role")
        field("color", "Colour")
        button("paint", "Paint") {
            enabledWhen("@role is not blank")
        }
        text("problem")
        text("primary", is = "\"Primary: {the colour for \"primary\" in @colors, or \"none\"}\"")
        text("accent", is = "\"Accent: {the colour for \"accent\" in @colors, or \"none\"}\"")
        text("count", "{the number of keys in @colors} roles")
    }

    on(start) {
        step("call @themes.theme")
    }

    on(click, paint) {
        step("call @themes.paint with @role = @role and @color = @color")
    }

    on(answer, of = themes.paint) {
        if("its status is 200") {
            step("set @colors to its body")
            step("clear @problem")
        }
        else {
            step("set @problem to its body's @error")
        }
    }

    on(answer, of = themes.theme) {
        if("its status is 200") {
            step("set @colors to its body")
        }
    }

    example("painting the primary role") {
        see(primary, "Primary: none")
        see(count, "0 roles")
        see(paint, disabled)
        type("primary", into = role)
        type("#334466", into = color)
        click(paint)
        see(primary, "Primary: #334466")
        see(accent, "Accent: none")
        see(count, "1 roles")
    }

    example("a bad colour") {
        type("accent", into = role)
        type("red", into = color)
        click(paint)
        see(problem, "color must be a valid Color")
        see(count, "0 roles")
    }
}
