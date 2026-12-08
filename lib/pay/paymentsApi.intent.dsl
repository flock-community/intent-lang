contract(pay.paymentsApi) {
    purpose("Taking payments and giving them back, over HTTP. Money leaves the customer: every charge reaches outside, and a refund is how it is undone.")
    language(2)

    import(pay.payments)

    everyEndpoint { answers(401, Problem) }  // without a known key, where one is needed (std.http.apiKey)
    everyEndpoint { answers(403, Problem) }  // a caller the service's access rules do not permit

    endpoint(charge, POST, "/charges", "takes a payment of that amount") {
        body(amount, Int)  // in cents
        body(description, Text)
        answers(201, Charge)
        answers(400, Problem)
        effect(external, of = amount)
        undoneBy(refund, id = "@charge.body.id")
    }

    endpoint(refund, POST, "/charges/{id}/refund", "gives a charge back, once") {
        path(id, ref(Charge))
        answers(200, Charge)
        answers(404, Problem)
        answers(409, Problem)  // already refunded
    }

    endpoint(getCharge, GET, "/charges/{id}", "one charge, as it stands now") {
        path(id, ref(Charge))
        answers(200, Charge)
        answers(404, Problem)
    }

    endpoint(sendReceipt, POST, "/charges/{id}/receipt", "sends the receipt of a charge to an email address") {
        path(id, ref(Charge))
        body(email, Text)
        answers(204)
        answers(404, Problem)
        effect(external)  // an email cannot be unsent
    }

    example("a charge") {
        call(charge, amount = 1250, description = " Yoga, 10 classes ")
        see(charge.status, 201)
        see(charge.body.id, 1)
        see(charge.body.description, "Yoga, 10 classes")
        see(charge.body.status, "Paid")
    }

    example("what a charge needs") {
        call(charge, amount = 0, description = "Nothing")
        see(charge.status, 400)
        see(charge.body.error, "Amount must be at least 1 cent")
        call(charge, amount = 100, description = "  ")
        see(charge.status, 400)
        see(charge.body.error, "Description is required")
    }
}
