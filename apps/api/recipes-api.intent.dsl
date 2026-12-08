app(RecipesApi) {
    purpose("A small recipe service for tests and demos: recipes with their ingredients inside them, read-only.")
    language(3)

    import(kitchen.recipes)

    implements(kitchen.recipesApi)

    state {
        has(recipes, List(Recipe)) {
            columns(id, name, serves, ingredients)
            row(1, "Pancakes", 4, listOf(recordOf(id = 1, qty = 250, unit = "g", what = "flour"), recordOf(id = 2, qty = 2, unit = "", what = "eggs"), recordOf(id = 3, qty = 0.5, unit = "l", what = "milk")))
            row(2, "Tea", 1, listOf(recordOf(id = 1, qty = 1, unit = "bag", what = "black tea")))
        }
    }

    endpoint(listRecipes) {
        if("there is a @search") {
            answer("200 with the @recipes whose @name contains @query.search")
        }
        answer("200 with @recipes")
    }

    example("recipes come with their ingredients") {
        call(listRecipes)
        see(listRecipes.body, rows = 2)
        see(listRecipes.`body[1]`.name, "Pancakes")
        see(listRecipes.`body[1]`.ingredients, rows = 3)
        see(listRecipes.`body[1]`.`ingredients[2]`.what, "eggs")
        see(listRecipes.`body[2]`.`ingredients[1]`.unit, "bag")
    }

    example("searching by name") {
        call(listRecipes, search = "Tea")
        see(listRecipes.body, rows = 1)
        see(listRecipes.`body[1]`.`ingredients[1]`.what, "black tea")
        call(listRecipes, search = "Soup")
        see(listRecipes.body, rows = 0)
    }
}
