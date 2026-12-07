app("JobChecks") {
    purpose("A job has no screen: the harness shows its state, and examples see it by name.")
    language(2)
    profile(job)

    record("Task") {
        has("id", Int)
        has("title", Text)
    }

    state {
        has("count", Int, 0)
        has("tasks", List(Task), listOf())
    }

    clock(1m)

    on(tick) {
        step("increase @count by 1")
    }

    example("counts") {
        tick
        see(count, 1)
        see(tasks, rows = 0)
        see(nothing, 1)  // expect: UNKNOWN_NAME
    }
}
