app("PaymentsApi") {
    purpose("A payment service for tests and demos: it keeps charges, refunds them once, and sends receipts.")
    purpose("A customer pays from the shop's page without a key; giving money back, looking a charge up and sending a receipt need the shop's key.")
    language(2)

    import(pay.payments)

    implements(pay.paymentsApi)

    behind("auth", std.http.apiKey) {
        set(keys) {
            columns(secret, owner)
            row("k-shop-5e1d", "Shop")
            row("k-till-77c2", "Till")
            row("k-old-0a9b", "Former")
        }
    }

    choice("Role", Merchant, Cashier)

    record("Grant") {
        has("who", Text)
        has("role", Role)
    }

    state {
        stored("grants", List(Grant)) {
            columns(who, role)
            row("Shop", Merchant)
            row("Till", Cashier)
        }
        stored("charges", List(Charge), listOf())
        stored("receipts", List(Int), listOf())  // the ids of the charges a receipt was sent for
    }

    access {
        roles(grants)
        rule("anyone, without a key, may call @charge")  // the customer's card allows a payment: a checkout page needs no key
        rule("a @Merchant may call @getCharge, @refund and @sendReceipt")
        rule("a @Cashier may call @getCharge and @sendReceipt")  // at the till: look a payment up, send its receipt, never give money back
    }

    endpoint("charge") {
        if("@amount is below 1") {
            answer("400 'Amount must be at least 1 cent'")
        }
        if("@description, trimmed, is blank") {
            answer("400 'Description is required'")
        }
        step("add a @Charge to the end of @charges with @id = the highest @id in @charges + 1, or 1 when there is none, the given @amount, @description trimmed and @status @Paid")
        answer("201 with the new charge")
    }

    endpoint("refund") {
        if("that charge does not exist") {
            answer("404 'No such charge'")
        }
        if("that charge is @Refunded") {
            answer("409 'Already refunded'")
        }
        step("set its @status to @Refunded")
        answer("200 with the charge")
    }

    endpoint("getCharge") {
        if("that charge does not exist") {
            answer("404 'No such charge'")
        }
        answer("200 with that charge")
    }

    endpoint("sendReceipt") {
        if("that charge does not exist") {
            answer("404 'No such charge'")
        }
        step("add @id to the end of @receipts")
        answer("204")
    }

    example("kept after a restart") {
        call(charge, amount = 1250, description = "Yoga")
        restart
        call(getCharge, as("Shop"), id = 1)
        see(getCharge.status, 200)
        call(charge, amount = 300, description = "Tea")
        see(charge.body.id, 2)
    }

    example("no such charge to look at") {
        call(getCharge, as("Shop"), id = 7)
        see(getCharge.status, 404)
        see(getCharge.body.error, "No such charge")
    }

    example("the shop refunds a charge, once") {
        call(charge, amount = 500, description = "Drop-in class")
        call(refund, as("Shop"), id = 1)
        see(refund.status, 200)
        see(refund.body.status, "Refunded")
        call(getCharge, as("Shop"), id = 1)
        see(getCharge.body.status, "Refunded")
        call(refund, as("Shop"), id = 1)
        see(refund.status, 409)
        see(refund.body.error, "Already refunded")
        call(refund, as("Shop"), id = 7)
        see(refund.status, 404)
    }

    example("a receipt, from the shop or the till") {
        call(charge, amount = 900, description = "Mat rental")
        call(sendReceipt, as("Till"), id = 1, email = "ann@example.com")
        see(sendReceipt.status, 204)
        call(sendReceipt, as("Shop"), id = 2, email = "ann@example.com")
        see(sendReceipt.status, 404)
    }

    example("the till never gives money back") {
        call(charge, amount = 900, description = "Mat rental")
        call(getCharge, as("Till"), id = 1)
        see(getCharge.status, 200)
        call(refund, as("Till"), id = 1)
        see(refund.status, 403)
        see(refund.body.error, "Not allowed")
        see(audit[1].caller, "")
        see(audit[1].endpoint, "charge")
        see(audit[2].caller, "Till")
        see(audit[2].decision, "refused")
        call(getCharge, as("Shop"), id = 1)
        see(getCharge.body.status, "Paid")
    }

    example("without a key a customer only pays") {
        call(charge, amount = 400, description = "Tea")
        see(charge.status, 201)
        call(refund, id = 1)
        see(refund.status, 401)
        see(refund.body.error, "Missing API key")
        call(getCharge, id = 1)
        see(getCharge.status, 401)
        call(refund, as("Former"), id = 1)
        see(refund.status, 403)
        call(sendReceipt, as("Former"), id = 1, email = "eve@example.com")
        see(sendReceipt.status, 403)
    }
}
