app(Pomodoro) {
    purpose("A focus timer: 25 minutes of work, then a 5 minute break; every fourth break is a long one of 15 minutes.")
    language(3)
    choice(Phase, Work, ShortBreak, LongBreak)

    state {
        has(phase, Phase, Work)
        has(remaining, Int, 1500)  // seconds left in this phase
        has(running, Bool, false)
        has(completed, Int, 0)  // work phases finished
    }

    clock(1s)

    screen {
        text(phaseName, is = "@Work shows 'Focus', @ShortBreak 'Short break', @LongBreak 'Long break'")
        text(time, "{@remaining as clock}")
        button(startStop, is = "'Pause' while @running, otherwise 'Start'")
        button(skip, "Skip")
        button(reset, "Reset")
        text(done, "{completed} done")
    }

    on(click, startStop) {
        step("flip @running")
    }

    on(tick) {
        if("not @running") {
            stop
        }
        step("decrease @remaining by 1")
        if("@remaining is now 0") {
            step("call @nextPhase")
        }
    }

    on(click, skip) {
        step("call @nextPhase")
    }

    // What ends a phase, for the clock and for Skip alike. It does not touch @running.
    operation(nextPhase) {
        if("@phase is @Work") {
            step("increase @completed by 1")
            if("@completed is now a multiple of 4") {
                step("set @phase to @LongBreak")
                step("set @remaining to 900")
            }
            else {
                step("set @phase to @ShortBreak")
                step("set @remaining to 300")
            }
        }
        else {
            step("set @phase to @Work")
            step("set @remaining to 1500")
        }
    }

    on(click, reset) {
        step("go back to the initial state: @Work, 1500, not @running, @completed 0")
    }

    example("initial screen") {
        see(phaseName, "Focus")
        see(time, "25:00")
        see(startStop, "Start")
        see(done, "0 done")
    }

    example("counting down") {
        click(startStop)
        see(startStop, "Pause")
        wait(3s)
        see(time, "24:57")
        click(startStop)
        wait(10s)
        see(time, "24:57")
        see(startStop, "Start")
    }

    example("work ends in a short break") {
        click(startStop)
        wait(1500s)
        see(phaseName, "Short break")
        see(time, "5:00")
        see(done, "1 done")
        see(startStop, "Pause")
        wait(300s)
        see(phaseName, "Focus")
        see(time, "25:00")
    }

    example("every fourth break is long") {
        click(skip)
        click(skip)
        click(skip)
        click(skip)
        click(skip)
        click(skip)
        see(phaseName, "Focus")
        see(done, "3 done")
        click(skip)
        see(phaseName, "Long break")
        see(time, "15:00")
        see(done, "4 done")
    }

    example("reset") {
        click(startStop)
        wait(5s)
        click(skip)
        click(reset)
        see(phaseName, "Focus")
        see(time, "25:00")
        see(startStop, "Start")
        see(done, "0 done")
    }
}
