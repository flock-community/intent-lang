app(NoticesApi) {
    purpose("Short notices for a team: each one disappears when its time is up, and nobody posts more than three an hour.")
    language(3)

    profile(api)

    contract {
        event(noticeExpired, Notice, "a notice's time was up, and it was removed")

        endpoint(post, POST, "/notices", "posts a notice that stays for the given number of minutes; at most 3 an hour from one sender") {
            body(text, Text)
            body(sender, Text)
            body(duration, Int)  // how many minutes the notice stays
            answers(201, Notice)
            answers(400, Problem)
            answers(429, Problem)
        }

        endpoint(list, GET, "/notices", "the notices, latest first") {
            answers(200, List(Notice))
        }
    }

    examplesStartAt("2026-09-24 09:00")

    record(Notice) {
        has(id, Int)
        has(text, Text)
        has(sender, Text)
        has(sentAt, DateTime)
        has(expiresAt, DateTime)
    }

    state {
        has(notices, List(Notice), listOf())
    }

    endpoint(post) {
        if("@text, trimmed, is blank") {
            answer("400 'Text is required'")
        }
        if("@duration is below 1 or above 1440") {
            answer("400 'Duration must be between 1 and 1440 minutes'")
        }
        if("3 or more of the @notices have this @sender and a @sentAt less than 60 minutes before @now") {
            answer("429 'At most 3 notices an hour'")
        }
        step("add a @Notice to the end of @notices with @id = the highest @id in @notices + 1, or 1 when there is none, @text trimmed, the given @sender, @sentAt = @now and @expiresAt = @duration minutes after @now")
        answer("201 with the new notice")
    }

    endpoint(list) {
        answer("200 with the @notices, the latest @sentAt first, and on the same @sentAt the highest @id first")
    }

    every(1m) {
        forEach(notice, in = notices, whose = "@expiresAt is at or before @now") {
            step("remove @notice from @notices")
            step("publish @noticeExpired with @notice")
        }
    }

    example("a notice lives for its minutes") {
        call(post, text = " Lunch at noon ", sender = "Ann", duration = 30)
        see(post.status, 201)
        see(post.body.text, "Lunch at noon")
        see(post.body.sentAt, date("2026-09-24 09:00"))
        see(post.body.expiresAt, date("2026-09-24 09:30"))
        wait(29m)
        call(list)
        see(list.body, rows = 1)
        wait(1m)
        see(noticeExpired.body.text, "Lunch at noon")
        call(list)
        see(list.body, rows = 0)
    }

    example("newest first") {
        call(post, text = "One", sender = "Ann", duration = 60)
        wait(5m)
        call(post, text = "Two", sender = "Bob", duration = 60)
        call(list)
        see(list.`body[1]`.text, "Two")
        see(list.`body[2]`.text, "One")
    }

    example("at most three an hour per sender") {
        call(post, text = "1", sender = "Ann", duration = 600)
        call(post, text = "2", sender = "Ann", duration = 600)
        wait(30m)
        call(post, text = "3", sender = "Ann", duration = 600)
        call(post, text = "4", sender = "Ann", duration = 600)
        see(post.status, 429)
        see(post.body.error, "At most 3 notices an hour")
        call(post, text = "B", sender = "Bob", duration = 600)
        see(post.status, 201)
        wait(30m)
        call(post, text = "5", sender = "Ann", duration = 600)
        see(post.status, 201)
    }

    example("bad input") {
        call(post, text = "  ", sender = "Ann", duration = 10)
        see(post.status, 400)
        see(post.body.error, "Text is required")
        call(post, text = "Hi", sender = "Ann", duration = 0)
        see(post.status, 400)
        see(post.body.error, "Duration must be between 1 and 1440 minutes")
        call(post, text = "Hi", sender = "Ann", duration = "soon")
        see(post.status, 400)
        see(post.body.error, "duration must be a whole number")
    }
}
