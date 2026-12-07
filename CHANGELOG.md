# Changelog

## Unreleased

- Death Trigger Alerts is part of Reminders now: death trigger cards at 0 HP (any system), its list moved into the Reminder list once per world, and its item settings still read. Its changed settings (HP attribute path, Only check non-player creatures, alert sound, volume) are copied once to the matching Reminders settings, worlds from before its list (the old feature names setting) get those names as death triggers, and its API names (`findTriggers`, `alert`, `triggerStatus`, with its `always` / `never` / `list` reasons and the matched entry's name as `detail`) keep working for macros. Default death triggers kept in its list come over even where "Add new actions from the default list" is off. Its item setting "never a death trigger" stays when the item's Reminder dialog is saved on Automatic, unless you clear it there. Death trigger cards follow "Whisper to the GM only" like every card: with it off they are public (Death Trigger Alerts always whispered them).
- Mythic, turn, recharge, aura, bloodied, damage, saving throw and spell reminders, each with its own setting. Recharge reminders also find a recharge set on an activity (dnd5e 5.x), and leave out items set to Never remind.
- New default reminder sound: the module's own alert chime (`modules/dxcufgbs-reminders/sounds/reminder-alert.ogg`), easier to notice than Foundry's notify sound. Worlds that picked their own sound keep it.
- The Debug Recorder snapshot and breadcrumbs cover the new card types.

## 1.1.1

- Optional support for Dxcufgb's Debug Recorder: while a GM records, the module adds a snapshot of its runtime state (Reminder list counts by kind, the current combat's eligible creatures and reminder counts, cards in chat, caught errors) and breadcrumbs for turn checks, posted cards, Use buttons, legendary resistance and list changes. It holds only counts, on/off values and the module's own fixed options, never creature, item or player names or the list's text. Without the recorder nothing changes.
