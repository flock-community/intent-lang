app(ToastDemo) {
    purpose("Proves std.feedback.Toast: a message appears, is replaced, and is dismissed.")
    language(2)

    import(std.feedback)

    screen {
        button(save, "Save")
        button(fail, "Fail")
        use(toast, Toast)
    }

    on(click, save) {
        step("call @toast.show with message = 'Saved'")
    }

    on(click, fail) {
        step("call @toast.show with message = 'Could not save'")
    }

    example("a message appears and is dismissed") {
        see(toast.message, hidden)
        see(toast.dismiss, hidden)
        click(save)
        see(toast.message, "Saved")
        click(toast.dismiss)
        see(toast.message, hidden)
    }

    example("a new message replaces the old one") {
        click(save)
        click(fail)
        see(toast.message, "Could not save")
    }
}
