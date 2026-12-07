bundle("kitchen.recipes") {
    purpose("Recipes and their ingredients. A recipe owns its ingredients: they are a list inside each recipe, and an ingredient's id is unique within its recipe.")
    language(2)

    record("Ingredient") {
        has("id", Int)
        has("qty", Decimal)
        has("unit", Text)
        has("what", Text)
    }

    record("Recipe") {
        has("id", Int)
        has("name", Text)
        has("serves", Int)
        has("ingredients", List(Ingredient), listOf())
    }
}
