bundle("ui.admin") {
    purpose("A calm, modern admin look for internal tools.")
    language(2)

    design {
        look("A calm, modern SaaS admin. Light neutral page background; white surfaces with a thin neutral border and a subtle shadow; comfortable spacing; dark neutral headings and muted neutral secondary text; the brand color for primary actions and the active navigation item.")
        color(brand, indigo)
        color(neutral, slate)
        color(success, emerald)
        color(warning, amber)
        color(danger, rose)
        font(sans)
        radius(large)
        density(comfortable)
    }

    component("StatCard", "A small uppercase muted label above a large semibold number.", as = card)
    component("EmptyState", "The title semibold, the hint as one line of muted text.", as = empty)
}
