# Stopgap

Stopgap finds temporary fixes that were never removed from an industrial plant, and warns when two of them are dangerous together. It is a Forge app for Jira, with an optional Confluence page and a Rovo agent.

## What it does

1. **Finds them.** It scans Jira tickets for bypasses, silenced alarms, temporary repairs, manual overrides and substitute parts. Closed tickets count too. A person confirms or rejects every match.
2. **Gives each one an owner and an end date.** When time runs out, the owner is told on the ticket. They can remove it, ask for more time, or ask to make it permanent. A different person has to approve.
3. **Warns about combinations.** Rules compare changes on the same equipment, and on equipment connected to it. Every warning says which rule raised it and why.
4. **Shows the plant.** A map, a register, a shift briefing, and a panel on each Jira ticket.

Stopgap flags items for people to check. It never shows that a plant is safe, and the rules need review by a process safety engineer before real use.

## Try it (for judges)

You need to be a Jira admin on the test site, with one project that has no required custom fields.

1. Open the installation link and install Stopgap on your Jira site.
2. In Jira, open **Apps > Stopgap** and allow access when asked.
3. Choose a project and select **Load sample plant**. This creates 12 tickets.
4. Open **Review**. The first ticket, "Control room noise complaint", is a closed ticket that hides a silenced alarm.
5. Select **Still in place**, then **Confirm it is in place**.
6. Open **Plant**. R-201 is now critical: its pressure trip is bypassed and its pressure alarm is silenced.
7. Open **Register**, find P-101, and approve the waiting extension.
8. Open any sample ticket in Jira and expand **Temporary change** on the right.
9. To clean up, open **Setup** and select **Delete sample data**.

**Optional:**
- **Rovo:** open the Stopgap agent and ask "What should I know before my shift?". The rest of the app works without Rovo.
- **Confluence:** connect Stopgap to Confluence, then publish from **Shift briefing**.
- **Your own tickets:** select **Scan Jira**.

## How it decides

The scan is rule-based and uses no AI model, so the same ticket always gives the same result. The rules are in [src/engine/detect.js](src/engine/detect.js) and [src/engine/risk.js](src/engine/risk.js).

| Combination on one unit | Level |
|---|---|
| Bypass and silenced alarm | Critical |
| Temporary repair and bypass | Critical |
| Temporary repair and silenced alarm | High |
| Manual override and bypass | High |
| Manual override and silenced alarm | High |
| Temporary repair and substitute part | Watch |
| Two changes of the same type | Watch |

A change past its end date raises the level by one. Connected equipment counts one level lower and is never critical. Admins can switch rules off.

## Privacy

- All data stays in Jira and Forge storage. The app calls no outside service.
- People see only the tickets Jira lets them open. If a restricted ticket is part of a warning, they see the equipment and type of change, but not the ticket.
- Deciding on an item needs edit permission on its ticket. Setup needs Jira admin.

## Develop

```
npm install
npm --prefix static/app install
npm test
npm run dev
```

`npm run dev` opens a local preview at http://localhost:5199. It runs the real app code against an in-memory copy of Jira.

| Path | Contents |
|---|---|
| `src/engine` | Detection and combination rules, with no Jira code |
| `src/service.js` | All app behaviour and permission checks |
| `src/adapters.js` | Jira, Confluence and storage calls |
| `static/app/src` | The interface |
| `static/app/dev` | Stand-ins for the local preview, never deployed |
