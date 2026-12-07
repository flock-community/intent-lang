app("Tabs") {
    purpose("Two screens, each with its own title and its own Back button.")
    language(2)

    state {
        has("visits", Int, 0)
    }

    screen("home", "/") {
        text("title", "Home")
        text("seen", "Visits: {@visits}")
        button("back", "Back")
    }

    screen("about", "/about") {
        text("aboutTitle", "About")
        button("aboutBack", "Back")
    }

    on(click, back) {
        step("go back")
    }

    on(click, aboutBack) {
        step("go back")
    }

    on(open, of = about) {
        step("increase @visits by 1")
    }

    example("each screen has its own title, and Back goes back") {
        see(title, "Home")
        open("/about")
        see(aboutTitle, "About")
        click(aboutBack)
        see(screen, home)
        see(title, "Home")
        see(seen, "Visits: 1")
    }
}
