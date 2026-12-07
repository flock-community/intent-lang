app("AccessInAScreen") {
    purpose("A screen cannot enforce access: whoever controls the browser controls the screen.")
    language(2)

    state {
        has("count", Int, 0)
    }

    access {  // expect: ACCESS
        rule("anyone may call @up")
    }

    screen {
        text("count")
        button("up", "Up")
    }

    on(click, up) {
        step("increase @count by 1")
    }

    example("up") {
        click(up)
        see(count, 1)
    }
}
