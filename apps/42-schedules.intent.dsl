app("Schedules") {
    purpose("Plan two jobs, one daily and one weekly, and see every job with when it runs.")
    language(2)

    uses(jobs.schedulesApi, as = plans, only = listOf(plan, schedules)) {
        testedWith("apps/api/schedules-api.intent.dsl")
    }

    state {
        has("rows", List(Schedule), listOf())
    }

    screen {
        button("daily", "Report every day at 09:00")
        button("weekly", "Backup every Monday at 02:00")
        list("rows", of = Schedule) {
            text("job")
            text("when", is = "\"{for a Daily trigger: \"daily, \" and its @at; for a Weekly trigger: \"every ' and its @day and ', ' and its @at}'")
        }
    }

    on(start) {
        step("call @plans.schedules")
    }

    on(click, daily) {
        step("call @plans.plan with @job = 'Report' and @trigger = a @Daily with @at = '09:00'")
    }

    on(click, weekly) {
        step("call @plans.plan with @job = 'Backup' and @trigger = (a @Weekly with @day = @Mon and @at = '02:00')")
    }

    on(answer, of = plans.plan) {
        if("its status is 201") {
            step("call @plans.schedules")
        }
    }

    on(answer, of = plans.schedules) {
        if("its status is 200") {
            step("set @rows to its body")
        }
    }

    example("a daily and a weekly job") {
        click(weekly)
        click(daily)
        see(rows, rows = 2)
        see(job, "Backup", row = 1)
        see(when, "every Mon, 02:00", row = 1)
        see(when, "daily, 09:00", row = 2)
    }
}
