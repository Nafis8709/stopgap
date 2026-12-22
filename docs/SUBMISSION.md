# Devpost submission

**Submitted December 22, 2026:** https://devpost.com/software/stopgap-aldfgw

**Category:** Apps for Specialized Industries
**Bonus prize:** Best Agents (the app includes a `rovo:agent` module and an action)

## Links to paste

**Video:** https://youtu.be/nGlpFnBvHUA

**Installation link:**

```
https://developer.atlassian.com/console/install/bfa0e99a-e618-489f-8d84-3726313f9cba?signature=AYABeG0%2BHYdeVxtO%2Fk4NBGTq5fUAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBnE6NFW3OKv%2FMjcMs9lP0EAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDOCPavY1rxt3KqbShwIBEIA7YfOFpCfr3jC3AAWsk3vcGISRJppzjFqibp4IeMiS4nNa7YECYrzTCQSFK2P0RGC%2BtpdrewCCNOEeXM4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHLwl2ASsMgrSy%2FBGywKDxjAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMg25rwSUzSn34ZLHKAgEQgDtI%2BWdJDv5brei4ci8zApQ6ThRD0dMHsbvLsdAy1LAVjhDDCYpbWYDcVV9F5mRX5Zzhd2aLRPxTg9pRwQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAeEansp1eS%2F70EHTZyoCQjgAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy1ab07XG4lPLEg2zUCARCAOx7bE4wpEmdMbKxLEPnSPm4emhbCz9URHFcjYgemxVSiZNbVrug%2BxAD1mZ5sAdxLTFlB42DLyePqBKEwAgAAAAAMAAAQAAAAAAAAAAAAAAAAAA1zbsKVAT4oIdB7WxSMilz%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKPiYjBarYDNDRrBNHdU1%2FkLyqvwazSpmor1LuF4BrcnqsM9TOG3Z8ojcgBeD0DAJ6SSWzn2FdmkPLFcHnLArHwsxc%3D&product=jira&product=confluence
```

**Privacy policy:** https://gist.github.com/Nafis8709/2cf890d55bdc03967a1e1d34e576cc88

## Tagline

Finds the temporary fixes nobody removed from an industrial plant, and warns when two of them are dangerous together. A Forge app for Jira, with a Rovo agent.

## Description

**The problem**

Plants install temporary hoses, bypasses and silenced alarms to keep running. The ticket gets closed. The fix stays.

In 1974, an explosion at the Flixborough chemical plant in England killed 28 workers. A temporary pipe change had not been properly reviewed. US process safety rules now require covered plants to address the "necessary time period" for a change before making it. But that only helps when someone records the change as temporary. Many are only mentioned in a work order.

**What Stopgap does**

Stopgap reads the work orders already in Jira and finds temporary changes nobody is tracking, including those in closed tickets. A person confirms each one. It then gets an owner and an end date, and extending it needs a second person.

Its main job is to spot combinations. A bypassed trip may be acceptable for a week. So may a silenced alarm. On the same reactor, they remove both the protection and the warning. Two different shifts may have made those two decisions in two different tickets. Stopgap puts them side by side and explains why they matter together.

**Who it is for**

Shift supervisors, maintenance planners and process safety engineers at plants that run work orders in Jira.

**How it uses Atlassian**

- A Forge app with a Jira page, a panel on each ticket, a daily check and Forge storage
- Jira search, permissions, comments and tickets
- A Rovo agent and action that answer "What should I know before my shift?" using only what the person is allowed to see. It is told never to call a unit safe. Ask whether one is safe to start, and it lists what is recorded and suggests who to ask
- A shift briefing that can be published to Confluence

**What is different**

Industrial change-management software tracks the changes people declare. Stopgap looks for the ones they did not, and compares them with each other.

**Limits**

The combination rules are a starting point and have not been validated by a safety engineer. The scan reads English only. Stopgap flags items for people to check, and never says a plant is safe.

## Video narration

Recorded on real Jira sites with sample data. The voice is AI-generated.

Every item on this screen was supposed to be temporary.

In 1974, an explosion at a chemical plant in Flixborough, England, killed twenty-eight people. A temporary pipe change had not been properly reviewed. Plants still depend on temporary fixes, and often the only record is one line in a closed ticket.

Here's one. This ticket is about noise in the control room, and it's closed. But look at the second sentence. Someone silenced the high pressure alarm on the reactor.

Stopgap reads tickets like this in Jira, and finds the ones nobody is tracking. It shows the exact words it matched, and why it thinks the change is still in place.

On its own, a silenced alarm might be fine for a week. But a different ticket says the pressure trip on the same reactor is bypassed. Together, that means no protection, and no warning.

A person makes the call. I confirm it's still in place, with an owner and an end date.

And on the plant map, the reactor turns critical. Two separate decisions, in two separate tickets, now side by side.

You can also just ask Rovo. Is this reactor safe to start? The agent won't guess. It says it can't tell you that, then lists the critical combination, and the tickets behind it.

Temporary changes run out. Asking for more time needs a reason, and a second person has to approve it.

When a fix finally comes out, someone records how it was checked. The critical warning clears.

The same information sits right on the Jira ticket, where people already work.

Before each shift, the briefing puts the worst first, and it can be published to Confluence.

Every warning comes from a rule you can read, and switch off. They're a starting point, for a plant's own safety engineers to review.

Stopgap. Find the temporary fixes nobody removed.

## Sources for the claims

- Flixborough: https://www.aiche.org/sites/default/files/2012-10-Beacon-English.pdf
- US rule, 29 CFR 1910.119(l)(2)(iv): https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.119

## Checklist

- [x] The app is deployed to production, and the installation page opens
- [x] The installation link works on a second, clean site
- [x] The judge steps in README.md work: install to ticket panel and Rovo on the second site, sample deletion and Confluence on the first
- [x] The video is public on YouTube and under 5 minutes
- [x] The category and bonus prize are selected
- [ ] Decide on the "Add payment details" notice in the Forge developer space before judging starts on January 5
- [x] Submitted before Tuesday, December 22, 12:00 pm Pacific (20:00 UTC)
