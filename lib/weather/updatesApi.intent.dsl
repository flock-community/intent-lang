contract("weather.updatesApi") {
    purpose("A station's updates: nothing to call, only events to hear.")
    language(2)

    import(weather.readings)

    event("updated", Reading)  // a new reading
    event("pinged", Ping)  // the station is alive; nothing else to say
}
