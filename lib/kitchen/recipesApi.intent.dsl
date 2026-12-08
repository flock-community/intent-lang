contract(kitchen.recipesApi) {
    purpose("Reading recipes with their ingredients, over HTTP: each recipe comes with its ingredients inside it.")
    language(3)

    import(kitchen.recipes)

    endpoint(listRecipes, GET, "/recipes", "the recipes, each with its ingredients inside it") {
        query(search, Maybe(Text))  // only recipes whose name contains it; every recipe when absent
        answers(200, List(Recipe))
    }

    example("every recipe, with its ingredients") {
        call(listRecipes)
        see(listRecipes.status, 200)
        see(listRecipes.body, rows = 2)
        see(listRecipes.`body[1]`.ingredients, rows = 3)
        see(listRecipes.`body[1]`.`ingredients[3]`.what, "milk")
    }
}
