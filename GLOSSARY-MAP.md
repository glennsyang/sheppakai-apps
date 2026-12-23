# Glossary Map

## Contexts

- [Meal Planner](./apps/mealplanner/GLOSSARY.md): pantry-driven dinner planning, recipes and the weekly shopping list
- [Budget](./apps/budget/GLOSSARY.md): household spending, budgets, recurring bills, savings and the window-cleaning books
- [Synapse](./apps/synapse/GLOSSARY.md): one person's agenda, tasks, journal, mood, fitness, meditation, family worship and shepherding visits
- [Invest](./apps/invest/GLOSSARY.md): one person's securities, holdings, cash and returns across accounts, at daily closes

## Shared language

Terms that mean the same thing in every app.

**Operator Alert**: A security or admin event (sign-ups, password resets, blocked sign-ins, admin
actions) sent to whoever runs the apps, not to the user it concerns.

_Avoid_: Auth alert, admin notification

**Push Notification**: A message to one user, shown on every device where that user turned on
notifications for that app.

_Avoid_: Alert (Invest's **Alert** is a price condition), ping, ntfy

## Relationships

- **Meal Planner → Synapse**: Synapse's morning digest shows today's Planned Dinner, read from Meal Planner's API
- **Budget → Synapse**: Synapse's morning digest shows Recurring Bills due this week, read from Budget's API
- **Meal Planner ↔ Budget**: both define **Household** the same way: the two people who share all of the app's data
- **Synapse and Invest are personal**: unlike Meal Planner and Budget, nothing in them is shared, so they have no Household
- **Synapse Food Entry ≠ Meal Planner Planned Dinner**: a Food Entry is what you ate; a Planned Dinner is what's planned. One never becomes the other automatically
