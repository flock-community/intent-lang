app("JobWithScreen") {
    purpose("A job that declares a screen is a mistake: the harness shows its state.")
    language(2)
    profile(job)

    state {
        has("count", Int, 0)
    }

    screen {
        text("count")  // expect: SYNTAX
    }
}
