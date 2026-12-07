app("Checkout") {
    purpose("Buy a class pass: one payment per click, never two, even when the connection drops.")
    purpose("Anyone pays; a refund is given by a member of staff, who types the shop's key.")
    language(2)
    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
        through(std.http.sendKey) {
            set(key, staffKey)
        }
    }

    state {
        has("staffKey", Text, "")  // the key a member of staff types to give a refund
        has("message", Text, "")
        has("paying", Bool, false)
        has("refunding", Bool, false)
        has("charge", Maybe(Charge), nothing)
    }

    screen {
        text("pass", "Yoga, 10 classes: € 125.00")
        field("staffKey", "Staff key")
        button("buy", "Pay") {
            enabledWhen("not @paying")
        }
        button("refund", "Refund") {
            enabledWhen("there is a @charge and not @refunding")
        }
        text("message") {
            visibleWhen("@message is not empty")
        }
    }

    on(click, buy) {
        step("set @paying to true")
        step("call @pay.charge with @amount = 12500 and @description = 'Yoga, 10 classes'")
    }

    on(answer, of = pay.charge) {
        step("set @paying to false")
        if("its status is 201") {
            step("set @charge to its body")
            step("set @message to \"Paid: charge {its body's @id}\"")
        }
        elseIf("its status is unknown") {
            step("set @message to \"We could not confirm the payment yet. Please don't pay again; we will let you know.\"")
        }
        else {
            step("set @message to 'Payment failed: {the error}'")
        }
    }

    on(click, refund) {
        step("set @refunding to true")
        if("there is a @charge") {
            step("undo @pay.charge")
        }
    }

    on(answer, of = pay.refund) {
        step("set @refunding to false")
        if("its status is 200") {
            step("set @charge to nothing")
            step("set @message to \"Refunded: charge {its body's @id}\"")
        }
        else {
            step("set @message to 'Refund failed: {the error}'")
        }
    }

    example("paying") {
        click(buy)
        see(message, "Paid: charge 1")
        click(buy)
        see(message, "Paid: charge 2")
    }

    example("a lost answer does not charge twice") {
        steer(pay, loseAnswer)
        click(buy)
        see(message, "Paid: charge 1")
        click(buy)
        see(message, "Paid: charge 2")
    }

    example("a slow answer charges once") {
        steer(pay, slow)
        click(buy)
        see(message, "Paid: charge 1")
    }

    example("the service restarts after the effect") {
        steer(pay, restartAfterEffect)
        click(buy)
        see(message, "Paid: charge 1")
        type("k-shop-5e1d", into = staffKey)
        click(refund)
        see(message, "Refunded: charge 1")
    }

    example("an expired key charges again") {
        steer(pay, expireKeys)
        click(buy)
        see(message, "Paid: charge 2")
    }

    example("the service is down") {
        steer(pay, fail, 3)
        click(buy)
        see(message, "We could not confirm the payment yet. Please don't pay again; we will let you know.")
        see(buy, enabled)
    }

    example("the service is down for a moment") {
        steer(pay, fail, 2)
        click(buy)
        see(message, "Paid: charge 1")
    }

    example("refunding") {
        click(buy)
        see(message, "Paid: charge 1")
        type("k-shop-5e1d", into = staffKey)
        click(refund)
        see(message, "Refunded: charge 1")
        see(refund, disabled)
    }

    example("a lost answer does not refund twice") {
        click(buy)
        see(message, "Paid: charge 1")
        type("k-shop-5e1d", into = staffKey)
        steer(pay, loseAnswer)
        click(refund)
        see(message, "Refunded: charge 1")
    }

    example("a refund needs the shop's key") {
        click(buy)
        see(message, "Paid: charge 1")
        click(refund)
        see(message, "Refund failed: Missing API key")
        see(refund, enabled)
        type("k-till-77c2", into = staffKey)
        click(refund)
        see(message, "Refund failed: Not allowed")
        type("k-shop-5e1d", into = staffKey)
        click(refund)
        see(message, "Refunded: charge 1")
    }
}
