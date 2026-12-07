app("Keywords") {
    purpose("Names that are keywords of Elm, TypeScript or Kotlin, or names the harness generates, build.")
    language(2)

    record("Model") {
        has("id", Int)
        has("in", Text)
        has("of", Int, 0)
        has("class", Bool, false)
        has("when", Text, "")
    }

    choice("Msg", Fun, Val, Object)

    state {
        has("type", Text, "")
        has("new", Int, 0)
        has("val", Msg, Fun)
        has("object", Bool, false)
        has("is", List(Model), listOf())
        has("as", Maybe(Text), nothing)
        has("fun", Int, 1)
    }

    derive {
        let("when", "the number of @is")
    }

    screen {
        field("type", "Type")
        select("val", "Kind")
        checkbox("object", "Object")
        button("var", "Add")
        text("new")
        text("when")
        list("is", of = Model) {
            text("in")
            text("of")
            checkbox("class")
            button("bump", "Up")
        }
    }

    on(click, var) {
        step("add a @Model to the end of @is with @id = the highest @id in @is + 1, or 1 when there is none, @in = @type")
        step("increase @new by 1")
    }

    on(click, bump) {
        step("increase the @of of that model by 1")
    }

    example("adding") {
        type("x", into = type)
        click(var)
        see(new, 1)
        see(when, 1)
        see(in, "x", row = 1)
        click(bump, row = 1)
        see(of, 1, row = 1)
    }
}
