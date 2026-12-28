# Obsidian project datekeeper

Obsidian project datekeeper manages automatic dates updates for phases / tasks of a project. A project phase is one markdown file with the following frontmatter properties / keys that are used to manage dates management:

- `start_date` - start date of project phase
- `duration_wd` - duration expressed in working days
- `duration_total` - duration in calendar days. not used in calculations, cosmetic only to show the real time duration
- `end_date` - end date of the project phase. It's start_date + duration_wd and taking into account working days (total time duration - non-working days in a week - holidays - responsible absences)
- `end_to_start` - dependencies on other project phases 
- `responsible` - person responsible with the phase. mainly used to load it's calendar with absences and update the dates.
- `tags` - every project phase must have a tag that identifies the file as a project phase, so it's not scanning or updating the wrong file.

There's also date options for calculations:

- working days in a week
- calendar with national holidays or company holidays
- calendar with personal holidays (person can be a responsible for a phase)

By default, start_date is inclusive and end_date is exclusive. Example. if `start_date` for a phase is 1 jan and duration is 3 days, then `end_date` will be the 4 jan and not the 3 jan. This is to avoid communication conflicts to stakeholders when they check the end date of a task and the contact you in the morning of the `end_date` to ask for the deliverable. This can be changed in the settings.
