bundle(weather.readings) {
    purpose("Weather readings as a station sends them, and a ping that says only that the station is alive.")
    language(3)

    choice(Station, Main)  // one station so far; more may come

    record(Reading) {
        has(city, Text)
        has(degrees, Int)
        has(station, Station)
    }

    record(Ping)
}
