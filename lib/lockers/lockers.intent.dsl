bundle("lockers.lockers") {
    purpose("Parcel lockers in a building: each locker has a number and a size; a parcel waits in one until it is picked up with its code.")
    language(2)

    choice("Size", Small, Medium, Large)

    refined("PickupCode", Text, count = 6, alphabet = "digits")  // exactly six digits, leading zeros allowed: 1,000,000 codes

    record("Locker") {
        key("number", Int)  // the number printed on the locker door
        has("size", Size)
    }
}
