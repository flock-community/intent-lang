// A platform is a contract the installation implements: each operation says its sentence, its params and the
// type it returns at once. `function` is not a word of the language (tests/dsl.test.ts).
platform(my.numbers) {
    purpose("The words of a platform's operations, each mistake on its line.")
    language(3)

    operation(double, "twice the number") {
        param(n, Int)
        returns(Int)
    }

    function(half, Int, n = Int)  // expect: SYNTAX

    operation(triple) {  // expect: SYNTAX
        param(n, Int)
        returns(Int)
    }

    operation(square, "the number times itself") {  // expect: NOT_YET
        param(n, Int)
    }

    operation(later, "the number, some time") {
        param(n, Int)
        answers(Int)  // expect: NOT_YET
    }

    operation(shout, "the text in capitals") {
        param(text, Text)
        returns(Text)
        returns(Text)  // expect: DUPLICATE
        step("set @text to its capitals")  // expect: SYNTAX
    }

    example("doubling") {
        call(double, n = 2)
        see(double, 4)
        call(half, n = 2)  // expect: UNKNOWN_NAME
    }
}
