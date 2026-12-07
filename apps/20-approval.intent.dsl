app("Approval") {
    purpose("A payment that goes out only after a person allows it: without a permission the call waits, a one-time permission lets one payment through, Reject drops that payment (the next one waits for approval again), and Stop blocks every external call.")
    purpose("This is a brake in the screen (std.actions), against an agent acting too fast; it is not access control: the payment service decides who may pay, refund and look up charges.")
    language(2)
    import(pay.payments)

    uses(pay.paymentsApi, as = pay) {
        testedWith("apps/api/payments-api.intent.dsl")
        through(std.actions) {
            set(agree, permissions)
            set(rejected, rejected)
            set(stop, stopped)
        }
    }

    state {
        stored("permissions", List(Permission), listOf())
        stored("rejected", List(Text), listOf())
        stored("stopped", Bool, false)
        stored("waiting", Bool, false)
        stored("message", Text, "")
    }

    screen {
        text("pass", "Yoga, 10 classes: € 125.00")
        button("buy", "Pay") {
            enabledWhen("not @waiting")
        }
        button("allow", "Approve") {
            enabledWhen("@waiting")
        }
        button("reject", "Reject") {
            enabledWhen("@waiting")
        }
        button("stop", "Stop everything")
        text("message") {
            visibleWhen("@message is not empty")
        }
    }

    on(click, buy) {
        step("call @pay.charge with @amount = 12500 and @description = 'Yoga, 10 classes'")
    }

    on(click, allow) {
        step("set @waiting to false")
        step("add a @Permission to the end of @permissions with @endpoint = 'pay.charge', @count = 1, @per = nothing, @upTo = 12500 and @approver = 'Sam'")
    }

    on(click, reject) {
        step("add 'pay.charge' to the end of @rejected")
    }

    on(click, stop) {
        step("set @stopped to true")
    }

    on(answer, of = pay.charge) {
        if("its status is held") {
            step("set @waiting to true")
            step("set @message to 'Waiting for approval'")
            stop
        }
        step("set @waiting to false")
        if("its status is rejected") {
            step("set @message to 'Payment rejected'")
        }
        elseIf("its status is 201") {
            step("set @message to \"Paid: charge {its body's @id}\"")
        }
        elseIf("its status is unknown") {
            step("set @message to 'We could not confirm the payment yet.'")
        }
        else {
            step("set @message to 'Payment failed: {the error}'")
        }
    }

    example("held, then approved") {
        click(buy)
        see(message, "Waiting for approval")
        see(buy, disabled)
        see(allow, enabled)
        click(allow)
        see(message, "Paid: charge 1")
        see(buy, enabled)
        see(allow, disabled)
    }

    example("one permission, one payment") {
        click(buy)
        click(allow)
        see(message, "Paid: charge 1")
        click(buy)
        see(message, "Waiting for approval")
    }

    example("held, then rejected") {
        click(buy)
        see(message, "Waiting for approval")
        see(reject, enabled)
        click(reject)
        see(message, "Payment rejected")
        see(buy, enabled)
        see(reject, disabled)
    }

    example("a rejection is about that payment, not every payment") {
        click(buy)
        click(reject)
        see(message, "Payment rejected")
        click(buy)
        see(message, "Waiting for approval")
        see(allow, enabled)
        click(allow)
        see(message, "Paid: charge 1")
    }

    example("a second approval, a second payment") {
        click(buy)
        click(allow)
        see(message, "Paid: charge 1")
        click(buy)
        click(allow)
        see(message, "Paid: charge 2")
    }

    example("a lost answer on the approved call") {
        click(buy)
        see(message, "Waiting for approval")
        steer(pay, loseAnswer)
        click(allow)
        see(message, "Paid: charge 1")
    }

    example("a held call waits across a restart") {
        click(buy)
        see(message, "Waiting for approval")
        restart
        see(message, "Waiting for approval")
        see(buy, disabled)
        click(allow)
        see(message, "Paid: charge 1")
    }

    example("the emergency stop") {
        click(stop)
        click(buy)
        see(message, "Payment failed: external calls are stopped (the emergency stop is on)")
    }
}
