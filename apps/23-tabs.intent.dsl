app(Tabs) {
    purpose("Two screens that share an element name: each has a Back button, and one handler belongs to the name.")
    language(2)

    state {
        has(visits, Int, 0)
    }

    screen(home, "/") {
        text(title, "Home")
        text(seen, "Visits: {@visits}")
        button(back, "Back")
    }

    screen(about, "/about") {
        text(title, "About")
        button(back, "Back")
    }

    on(click, back) {
        step("go back")
    }

    on(open, about) {
        step("increase @visits by 1")
    }

    example("each screen has its own title, and Back goes back") {
        see(title, "Home")
        open("/about")
        see(title, "About")
        click(back)
        see(screen, home)
        see(title, "Home")
        see(seen, "Visits: 1")
    }
}
