bundle("pay.payments") {
    purpose("Payments: an amount taken from a customer, and given back.")
    language(2)

    choice("ChargeStatus", Paid, Refunded)

    record("Charge") {
        has("id", Int)
        has("amount", Int)  // in cents
        has("description", Text)
        has("status", ChargeStatus)
    }
}
