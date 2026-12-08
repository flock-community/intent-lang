contract(lockers.lockersApi) {
    purpose("Parcel lockers over HTTP: a courier deposits a parcel into a free locker of a size and gets the locker number and a pickup code; the recipient picks it up with both; anyone may ask how many lockers of each size are free.")
    language(3)

    import(lockers.lockers)

    record(Deposit) {
        has(locker, Int)  // the number of the locker the parcel went into
        has(code, PickupCode)  // the secret the recipient needs; told only to the courier, once
        has(expiresAt, DateTime)  // 72 hours after the deposit; the locker is freed then
    }

    record(Pickup) {
        has(locker, Int)  // the locker that is free again
        has(size, Size)
    }

    record(FreeCount) {
        has(size, Size)
        has(free, Int)  // lockers of this size holding no parcel
    }

    endpoint(deposit, POST, "/parcels", "puts a parcel into a free locker of that size, and gives the locker's number and a pickup code") {
        body(size, Size)
        answers(201, Deposit)
        answers(401, Problem)  // no known courier key (std.http.apiKey)
        answers(409, Problem)  // no locker of that size is free
    }

    endpoint(pickup, POST, "/lockers/{number}/pickup", "takes the parcel out of a locker, with its pickup code") {
        path(number, Int)
        body(code, PickupCode)
        answers(200, Pickup)
        answers(403, Problem)  // the code is not this parcel's code
        answers(404, Problem)  // no such locker, or no parcel in it
    }

    endpoint(freeLockers, GET, "/lockers/free", "how many lockers of each size are free") {
        answers(200, List(FreeCount))  // one row per size: Small, Medium, Large
    }

    example("a parcel is deposited and picked up once") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        see(deposit.status, 201)
        call(pickup, number = deposit.body.locker, code = deposit.body.code)
        see(pickup.status, 200)
        see(pickup.body.size, "Small")
        call(pickup, number = deposit.body.locker, code = deposit.body.code)
        see(pickup.status, 404)
    }

    example("every size is counted") {
        call(freeLockers)
        see(freeLockers.status, 200)
        see(freeLockers.body, rows = 3)
        see(freeLockers.`body[1]`.size, "Small")
        see(freeLockers.`body[2]`.size, "Medium")
        see(freeLockers.`body[3]`.size, "Large")
    }
}
