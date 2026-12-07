app("Recipes") {
    purpose("Recipes from the recipe service, each shown with its ingredients inside it, and a search by name.")
    language(2)
    import(kitchen.recipes)

    uses(kitchen.recipesApi, as = kitchen) {
        testedWith("apps/api/recipes-api.intent.dsl")
    }

    state {
        has("recipes", List(Recipe), listOf())
        has("search", Text, "")
    }

    screen {
        heading("Recipes")
        field("search", "Search")
        button("find", "Find")
        list("recipes", of = Recipe, as = cards) {
            text("name")
            text("serves", "Serves {serves}")
            list("ingredients", of = Ingredient) {
                text("qty", "{qty as decimal}")
                text("unit")
                text("what")
            }
        }
    }

    on(start) {
        step("call @kitchen.listRecipes")
    }

    on(click, find) {
        if("@search, trimmed, is blank") {
            step("call @kitchen.listRecipes")
        }
        else {
            step("call @kitchen.listRecipes with @search = @search, trimmed")
        }
    }

    on(answer, of = kitchen.listRecipes) {
        if("its status is 200") {
            step("set @recipes to its body")
        }
    }

    example("recipes with their ingredients") {
        see(recipes, rows = 2)
        see(name, "Pancakes", row = 1)
        see(serves, "Serves 4", row = 1)
        see(ingredients, rows = 3, row = 1)
        see(what, "milk", row = 3, inRow = 1)
        see(qty, "0.5", row = 3, inRow = 1)
        see(unit, "l", row = 3, inRow = 1)
        see(qty, "250", row = 1, inRow = 1)
        see(ingredients, rows = 1, row = 2)
        see(what, "black tea", row = 1, inRow = 2)
    }

    example("searching by name") {
        type("Tea", into = search)
        click(find)
        see(recipes, rows = 1)
        see(what, "black tea", row = 1, inRow = 1)
        type("  ", into = search)
        click(find)
        see(recipes, rows = 2)
    }
}
