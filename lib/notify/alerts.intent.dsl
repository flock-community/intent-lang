bundle("notify.alerts") {
    purpose("Alerts with a level, as an existing service names them on the wire (lower case).")
    language(2)

    choice("Level", Info(wire = "info"), Urgent(wire = "urgent"))

    record("Alert") {
        has("id", Int)
        has("text", Text)
        has("level", Level)
    }
}
