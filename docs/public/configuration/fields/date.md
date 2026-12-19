---
title: Date
description: Pick a calendar date, a local time, or a timestamp in a shared timezone.
---

Use `type: date` for a calendar day. Add `time: true` to include a clock. Dates don't schedule publication.

```yaml
- name: event_date
  type: date
  options:
    format: yyyy-MM-dd
```

A birthday such as `2026-05-12` stays May 12 wherever you open the editor. A time without an offset, such as `2026-05-12T14:30`, stays at 14:30.

## Use a shared timezone

For an event in Paris, set the timezone on the field in `.pages.yml`.

```yaml
- name: published_at
  type: date
  options:
    time: true
    timezone: Europe/Paris
    format: "yyyy-MM-dd'T'HH:mm:ssXXX"
```

An editor in Singapore and one in New York both see Paris time. Enter 09:00 and check the saved file. The offset is `+01:00` in January and `+02:00` in July. Use `UTC` for a clock that stays on UTC year-round.

When clocks move forward, the editor asks you to choose another time if you enter a skipped time. When clocks move back, choose one of the two offsets for a repeated time. The server checks your choice before saving.

## Existing files

Saving an unrelated field preserves the original timestamp, including its offset and fractional seconds. With a timezone configured, the picker and collection show an existing instant in that zone. The file keeps its original representation until you edit the date. Adding a timezone does not assign one to old timezone-free values. You can still save other fields if an existing time falls between the new picker intervals. Editing the time applies the new settings.

Without a timezone, an existing timestamp displays its own clock and offset. An offset like `+02:00` alone doesn't identify a region or predict future daylight-saving changes. Set a timezone if you want those adjustments.

New entries use the current date and time in the field's timezone, or UTC if you omit it. Set `default: ""` to start empty. A missing date on an existing entry stays missing. Filename tokens such as `{year}` still use UTC.

## Options

| Option       | Description                                                                                                                                                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `time`       | Set to `true` to include a time picker. Enable it when the format includes hours and minutes.                                                                                                                                                                                                                             |
| `timezone`   | Optional IANA timezone name such as `America/New_York`, or `UTC`. Requires `time: true`.                                                                                                                                                                                                                                  |
| `format`     | Storage format using [date-fns tokens](https://date-fns.org/docs/format). Defaults to `yyyy-MM-dd`, `yyyy-MM-dd'T'HH:mm` with time, or `yyyy-MM-dd'T'HH:mmXXX` with a timezone. A custom zoned format must include a date, hours, minutes and an offset such as `XXX`. For a 12-hour clock, include AM/PM with `hh:mm a`. |
| `min`, `max` | Earliest and latest picker values, for example `2026-01-01` or `2026-01-01T09:00`.                                                                                                                                                                                                                                        |
| `step`       | Picker interval in days for dates or seconds for times. For example, use `900` for quarter hours. Use `any` to allow any interval.                                                                                                                                                                                        |
