contract(jobs.schedulesApi) {
    purpose("When a job runs: every day at a time, or every week on a day at a time. On the wire a trigger says which by its kind.")
    language(2)

    choice(Day,
        Mon(wire = "mon"),
        Tue(wire = "tue"),
        Wed(wire = "wed"),
        Thu(wire = "thu"),
        Fri(wire = "fri"),
        Sat(wire = "sat"),
        Sun(wire = "sun")
    )

    refined(Clock, Text, matching = "([01][0-9]|2[0-3]):[0-5][0-9]")  // a time of day, "09:00"

    record(Daily) {
        has(at, Clock)
    }

    record(Weekly) {
        has(day, Day)
        has(at, Clock)
    }

    union(Trigger, Daily(wire = "daily"), Weekly(wire = "weekly"))

    record(Schedule) {
        has(id, Int)
        has(job, Text)
        has(trigger, Trigger)
    }

    endpoint(plan, POST, "/schedules", "plans when a job runs: every day or every week, at a time") {
        body(job, Text)
        body(trigger, Trigger)
        answers(201, Schedule)
        answers(400, Problem)
    }

    endpoint(schedules, GET, "/schedules", "every schedule, in the order they were planned") {
        answers(200, List(Schedule))
    }

    example("a weekly and a daily job") {
        call(plan, job = "Backup", trigger = recordOf(kind = "weekly", day = "mon", at = "02:00"))
        see(plan.status, 201)
        see(plan.body.trigger.kind, "Weekly")
        see(plan.body.trigger.day, "Mon")
        call(plan, job = "Report", trigger = recordOf(kind = "daily", at = "09:00"))
        call(schedules)
        see(schedules.body, rows = 2)
        see(schedules.`body[2]`.trigger.kind, "Daily")
        see(schedules.`body[2]`.trigger.at, "09:00")
    }
}
