app("ToastDemo") {
    purpose("Proves std.feedback.Toast: a message appears, is replaced, and is dismissed.")
    language(2)

    import(std.feedback)

    screen {
        button("save", "Save")
        button("fail", "Fail")
        use("toast", Toast)
    }

    on(click, save) {
        step("set @toast.message to 'Saved'")
    }

    on(click, fail) {
        step("set @toast.message to 'Could not save'")
    }

    example("a message appears and is dismissed") {
        see(toast.message, hidden)
        see(toast.dismiss, hidden)
        click(save)
        see(toast.message, "Saved")
        click(toast, part = "dismiss")
        see(toast.message, hidden)
    }

    example("a new message replaces the old one") {
        click(save)
        click(fail)
        see(toast.message, "Could not save")
    }
}
