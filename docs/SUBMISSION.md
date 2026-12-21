# Devpost submission

**Category:** Apps for Specialized Industries
**Bonus prize:** Best Agents (the app includes a `rovo:agent` module and an action)

Check every claim below against the deployed app before you submit.

## Tagline

Every item on this screen was supposed to be temporary.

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
- A Rovo agent and action that answer "What should I know before my shift?" using only what the person is allowed to see
- A shift briefing that can be published to Confluence

**What is different**

Industrial change-management software tracks the changes people declare. Stopgap looks for the ones they did not, and compares them with each other.

**Limits**

The combination rules are a starting point and have not been validated by a safety engineer. The scan reads English only. Stopgap flags items for people to check, and never says a plant is safe.

## Video script (about 3 minutes)

Record a real Jira site, not the local preview. Use no music or logos you do not have permission to use.

| Time | Show | Say |
|---|---|---|
| 0:00 | The plant map with the sample loaded | "Every item on this screen was supposed to be temporary." |
| 0:10 | Stay on the map | "In 1974, an explosion at a plant in Flixborough killed 28 workers. A temporary pipe change had not been properly reviewed. Plants still rely on temporary fixes, and the record is often one line in a closed ticket." |
| 0:35 | A closed sample ticket in Jira: "Control room noise complaint" | "This ticket is about noise. It is closed. But read the second sentence: someone silenced the pressure alarm on the reactor." |
| 0:55 | Stopgap, Review tab | "Stopgap found it. It shows the exact words, and why it thinks the alarm is still off." |
| 1:10 | Point at the red warning | "On its own, that may be fine. But another ticket says the pressure trip on the same reactor is bypassed. Together, there is no protection and no warning." |
| 1:30 | Confirm it, then open Plant | "I confirm it, give it an owner and an end date, and the reactor turns critical." |
| 1:50 | Register: approve the P-101 extension | "Temporary changes run out. More time needs a reason, and a second person." |
| 2:10 | Mark the R-201 bypass as removed. The critical warning clears. | "When one is removed, someone records how it was checked, and the warning clears." |
| 2:25 | Rovo: "What should I know before my shift?" | "Before a shift, I can just ask. It only uses tickets I am allowed to see." |
| 2:45 | Setup: the rules | "Every warning comes from a rule you can read, and switch off. There is no black box." |
| 2:55 | The map | "Stopgap. Find the temporary fixes nobody removed." |

## Sources for the claims

- Flixborough: https://www.aiche.org/sites/default/files/2012-10-Beacon-English.pdf
- US rule, 29 CFR 1910.119(l)(2)(iv): https://www.osha.gov/laws-regs/regulations/standardnumber/1910/1910.119

## Before you submit

- [ ] The app is deployed to production, and the installation link works on a second, clean site
- [ ] All the judge steps in README.md work on that second site
- [ ] The video is public on YouTube and under 5 minutes
- [ ] The category and bonus prize are selected
- [ ] The Forge developer space has no billing notice that could stop the app in January
- [ ] Submitted before Tuesday, December 22, 12:00 pm Pacific (20:00 UTC)
