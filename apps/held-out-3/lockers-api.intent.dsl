app("LockersApi") {
    purpose("The parcel lockers of one building. A courier deposits a parcel into a free locker of the size asked for and gets the locker number and a six-digit pickup code. The recipient picks it up with the number and the code; after that the locker is free again. A parcel not picked up within 72 hours expires and its locker is freed. A locker never holds two parcels.")
    language(2)

    profile(api)
    implements(lockers.lockersApi)
    import(lockers.lockers)

    examplesStartAt("2026-09-24 09:00")

    behind("secure", std.http.secure)
    behind("auth", std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-courier-a1", "Courier A")
            row("k-courier-b2", "Courier B")
        }
    }

    // Who may do what: a courier (any known key) deposits; the recipient picks up with the number and the
    // code (no key: the code is the secret); anyone may see how many lockers are free.
    access {
        rule("any caller may call @deposit")
        rule("anyone, without a key, may call @pickup and @freeLockers")
    }

    record("Parcel") {
        has("locker", ref(Locker))  // the locker it waits in
        has("code", PickupCode)
        has("depositedAt", DateTime)
        has("expiresAt", DateTime)  // 72 hours after depositedAt
    }

    state {
        has("lockers", List(Locker)) {
            columns(number, size)
            row(1, Small)
            row(2, Small)
            row(3, Small)
            row(4, Medium)
            row(5, Medium)
            row(6, Large)
        }
        stored("parcels", List(Parcel), listOf())
    }

    derive {
        let("waiting", List(Parcel), "the @parcels whose @expiresAt is after @now")  // not yet expired
        let("empty", List(Locker), "the @lockers that hold no parcel of @waiting")
        let("freeCounts", List(FreeCount), "one @FreeCount for each value of @Size in declared order (@Small, @Medium, @Large): @size is that value, and @free is the number of @empty with that @size")
        let("freeCode", "a random @PickupCode not among the @code of @waiting")  // a code no waiting parcel has
    }

    endpoint("deposit") {
        step("remove from @parcels every parcel whose @expiresAt is at or before @now")
        if("there is no locker in @empty whose @size is @body.size") {
            answer("409 'No {size} locker is free'")
        }
        if("there is no @freeCode") {
            answer("409 'No pickup code is free'")
        }
        step("add a @Parcel to the end of @parcels with @locker = the lowest @number of the @empty whose @size is @body.size, @code = @freeCode, @depositedAt = @now and @expiresAt = 72 hours after @now")
        answer("201 with a @Deposit with @locker, @code and @expiresAt of the new parcel")
    }

    endpoint("pickup") {
        if("there is no locker in @lockers whose @number is @path.number") {
            answer("404 'No locker {number}'")
        }
        if("there is no parcel in @waiting whose @locker is @path.number") {
            answer("404 'Locker {number} is empty'")
        }
        if("the @code of that parcel is not @body.code") {
            answer("403 'Wrong pickup code'")
        }
        step("remove that parcel from @parcels")
        answer("200 with a @Pickup with @locker = @path.number and @size = the @size of that locker")
    }

    endpoint("freeLockers") {
        answer("200 with @freeCounts")
    }

    every(1m) {
        forEach("old", in = parcels, whose = "@expiresAt is at or before @now") {
            step("remove @old from @parcels")
        }
    }

    always {
        rule("no two @parcels have the same @locker")
        rule("no two @waiting have the same @code")
        rule("every @Parcel's @locker is the @number of a locker in @lockers")
        rule("every @Parcel's @expiresAt is exactly 72 hours after its @depositedAt")
    }

    example("all lockers are free at first") {
        call(freeLockers)
        see(freeLockers.status, 200)
        see(freeLockers.body, rows = 3)
        see(freeLockers.body[1].size, "Small")
        see(freeLockers.body[1].free, 3)
        see(freeLockers.body[2].size, "Medium")
        see(freeLockers.body[2].free, 2)
        see(freeLockers.body[3].size, "Large")
        see(freeLockers.body[3].free, 1)
    }

    example("a courier deposits into the lowest free locker of that size") {
        steerRandom(PickupCode, "308122")
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Medium)
        see(deposit.status, 201)
        see(deposit.body.locker, 4)
        see(deposit.body.code, "308122")
        see(deposit.body.expiresAt, date("2026-09-27 09:00"))
        call(deposit, header(`x-api-key`, "k-courier-b2"), size = Medium)
        see(deposit.body.locker, 5)
        call(freeLockers)
        see(freeLockers.body[1].free, 3)
        see(freeLockers.body[2].free, 0)
        see(freeLockers.body[3].free, 1)
    }

    example("no free locker of that size") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Large)
        see(deposit.status, 201)
        see(deposit.body.locker, 6)
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Large)
        see(deposit.status, 409)
        see(deposit.body.error, "No Large locker is free")
        call(freeLockers)
        see(freeLockers.body[3].free, 0)
    }

    example("the recipient picks up with the right code, and the locker is free again") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        see(deposit.body.locker, 1)
        call(pickup, number = 1, code = deposit.body.code)
        see(pickup.status, 200)
        see(pickup.body.locker, 1)
        see(pickup.body.size, "Small")
        call(freeLockers)
        see(freeLockers.body[1].free, 3)
        call(pickup, number = 1, code = deposit.body.code)
        see(pickup.status, 404)
        see(pickup.body.error, "Locker 1 is empty")
        call(deposit, header(`x-api-key`, "k-courier-b2"), size = Small)
        see(deposit.body.locker, 1)
    }

    example("a wrong code is refused and the parcel stays") {
        steerRandom(PickupCode, "308122")
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        see(deposit.body.code, "308122")
        call(pickup, number = 1, code = "308123")
        see(pickup.status, 403)
        see(pickup.body.error, "Wrong pickup code")
        call(pickup, number = 2, code = "308122")
        see(pickup.status, 404)
        see(pickup.body.error, "Locker 2 is empty")
        call(freeLockers)
        see(freeLockers.body[1].free, 2)
        call(pickup, number = 1, code = "308122")
        see(pickup.status, 200)
    }

    example("two waiting parcels never share a code") {
        steerRandom(PickupCode, "308122", "308122", "555001")
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        see(deposit.body.code, "308122")
        call(deposit, header(`x-api-key`, "k-courier-b2"), size = Small)
        see(deposit.body.code, "555001")
        call(pickup, number = 2, code = "555001")
        see(pickup.status, 200)
    }

    example("a code is free again once its parcel is picked up") {
        steerRandom(PickupCode, "000042", "000042")
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        call(pickup, number = 1, code = "000042")
        see(pickup.status, 200)
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        see(deposit.body.code, "000042")
    }

    example("a locker that does not exist, and a code that is not six digits") {
        call(pickup, number = 99, code = "123456")
        see(pickup.status, 404)
        see(pickup.body.error, "No locker 99")
        call(pickup, number = 1, code = "12345")
        see(pickup.status, 400)
        see(pickup.body.error, "code must be a valid PickupCode")
        call(pickup, number = 1)
        see(pickup.status, 400)
        see(pickup.body.error, "code is required")
    }

    example("a deposit needs a size and a courier's key") {
        call(deposit, header(`x-api-key`, "k-courier-a1"))
        see(deposit.status, 400)
        see(deposit.body.error, "size is required")
        call(deposit, size = Small)
        see(deposit.status, 401)
        see(deposit.body.error, "Missing API key")
        call(deposit, header(`x-api-key`, "k-nobody"), size = Small)
        see(deposit.status, 401)
        see(deposit.body.error, "Unknown API key")
        call(freeLockers)
        see(freeLockers.body[1].free, 3)
    }

    example("a parcel can be picked up until 72 hours have passed") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Large)
        wait(71h)
        call(freeLockers)
        see(freeLockers.body[3].free, 0)
        wait(59m)
        call(pickup, number = 6, code = deposit.body.code)
        see(pickup.status, 200)
    }

    example("after exactly 72 hours the parcel expires and its locker is free") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Large)
        wait(3d)
        call(freeLockers)
        see(freeLockers.body[3].free, 1)
        call(pickup, number = 6, code = deposit.body.code)
        see(pickup.status, 404)
        see(pickup.body.error, "Locker 6 is empty")
        call(deposit, header(`x-api-key`, "k-courier-b2"), size = Large)
        see(deposit.status, 201)
        see(deposit.body.locker, 6)
    }

    example("parcels survive a restart") {
        call(deposit, header(`x-api-key`, "k-courier-a1"), size = Small)
        restart
        call(freeLockers)
        see(freeLockers.body[1].free, 2)
        call(pickup, number = 1, code = deposit.body.code)
        see(pickup.status, 200)
    }
}
