app("JsonChecks") {
    purpose("1.1: a Json is a value the spec does not own: held, passed on and compared, never read into or shown.")
    language(2)

    record("Notice") {
        has("title", Text)
        has("actions", Json)  // expect-not: SYNTAX
    }

    state {
        stored("answer", Maybe(Json), nothing)
        has("last", Json, recordOf())
        has("many", List(Json), listOf())
        has("title", Text, "")
        has("n", Int, 0)
        has("notices", List(Notice), listOf())
    }

    derive {
        let("ordered", "@notices sorted by @actions")  // expect: TYPE
    }

    screen {
        text("shown", "{@last}")  // expect: TYPE
        text("count", "{@n}")
        button("go", "Go")
    }

    on(click, go) {
        step("set @last to @title")  // expect-not: TYPE
        step("set @title to @last")  // expect: TYPE
        step("set @title to @last's @text")  // expect: TYPE
        step("set @n to the number of items in @last")  // expect: TYPE
        step("set @last to a random @Json")  // expect: RANDOM
        step("add @title to the end of @many")  // expect-not: TYPE
        if("@last is @answer") {  // expect-not: TYPE
            step("set @n to 1")
        }
    }

    example("nothing yet") {
        see(count, "0")
    }
}
