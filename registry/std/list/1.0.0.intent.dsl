bundle("std.list") {
    purpose("Showing long lists in pieces.")
    language(2)

    component("Pager", "The page info on the left; the previous and next buttons on the right.", as = footer) {
        param("items", doc = "the list to show one page at a time: a state or derived list")
        param("size", default = 5)
        state {
            has("page", Int, 1)  // the page asked for; {current} is the page shown
        }
        derive {
            let("pageCount", "the number of {items} divided by {size}, rounded up, but at least 1")
            let("current", "the smaller of {page} and {pageCount}")  // never past the last page, also when {items} gets shorter
            let("visible", "the {items} from position ({current} - 1) × {size} + 1 on, at most {size} of them")
        }
        screen {
            text("pageInfo", "Page {current} of {pageCount}")
            button("previous", "Previous", as = secondary) {
                enabledWhen("{current} is above 1")
            }
            button("next", "Next", as = secondary) {
                enabledWhen("{current} is below {pageCount}")
            }
        }
        on(click, previous) {
            step("set {page} to {current} - 1")
        }
        on(click, next) {
            step("set {page} to {current} + 1")
        }
    }
}
