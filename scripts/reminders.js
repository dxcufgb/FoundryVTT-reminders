/**
 * Dxcufgb's Reminders (dxcufgbs-reminders)
 * Foundry VTT V13. Built for dnd5e (4.x / 5.x); other systems get name-based matching only.
 *
 * Keeps legendary actions, villain actions, lair actions and legendary resistances in the GM's chat
 * at the right moments:
 *   - After a player character's turn: one card listing every NPC in combat that still has
 *     legendary points left, with its legendary and villain actions, the cost of each and how many
 *     points remain. "Use an Action" expands native Use buttons (item.use()), so points are spent
 *     through the system's own pipeline.
 *   - Villain actions can be used once per combat each (used ones are left off later cards).
 *     The module spends no legendary points for them; Use runs the item's own pipeline.
 *   - Lair actions (2014 rules): a card when the turn order passes the lair's initiative count.
 *     In dnd5e the creature's lair setting (resources.lair.value) must be on.
 *   - Legendary resistance: a whisper when a creature fails a saving throw and still has uses left,
 *     with a button that spends one.
 *   - When hit (dnd5e): a whisper when a creature with a "hit" trait (Heated Body, Parry, Rust Metal...)
 *     is hit by an attack, read from the attack roll's chat message (its targets and their AC). Entries
 *     trigger on melee hits, or on any hit with attack: "any".
 *   - Death triggers: a whisper (with its own sound) when a creature with a "death" feature (Undead
 *     Fortitude, Death Burst, Relentless Endurance...) drops to 0 HP. HP comes from the HpPath setting or
 *     the system's primary token attribute, so this works in any system. This used to be the separate
 *     Death Trigger Alerts module (dxcufgbs-death-trigger): while that module is still on, these cards
 *     wait, and on the first start its world list is moved into the Reminder list once.
 *     Death triggers of other creatures come along (setting "Death triggers of other creatures"): the
 *     killer's (Great Weapon Master), the caster of a mark on it (Hunter's Mark), the companion's owner, and
 *     creatures in range (Keeper of Souls). Death triggers on a death saving throw (trigger "death_save": Searing
 *     Vengeance, Durable; with `whose` "allies" / "both" also an ally's, Circle of Mortality) come when a dnd5e death
 *     save is about to be rolled; a player's roll reaches the active GM over the module socket.
 *   - Mythic actions (dnd5e activation "mythic"): on the legendary card once the creature's mythic trait has
 *     triggered in this combat (it came back from 0 HP, or the GM pressed "Mythic trait used" on its 0 HP card).
 *   - Start / end of turn: one card with the creature's own turn traits (Regeneration, noting fire or acid
 *     taken since its last turn; Berserk at low HP; the hydra's Multiple Heads at the end of its turn), its
 *     recharge abilities (ready or not, with a roll button), and the auras of others it starts its turn in (Stench).
 *   - Bloodied: a card when a creature drops to half HP or less and has a trait for that (list entries, or a
 *     description such as "while Bloodied").
 *   - Damage taken (dnd5e): Lightning Absorption, Split... when the damage types match, and Swallow when the
 *     damage in one turn reaches the entry's threshold.
 *   - Saving throws (dnd5e): Magic Resistance, Evasion... while the save's roll dialog is open.
 *   - Spells (dnd5e): Counterspell when an opposing creature in range casts a spell.
 *   Every kind has its own on/off setting. Legendary / villain / mythic, lair, legendary resistance and death trigger
 *   cards always go to the GMs; the other cards are whispered to them while "Whisper to the GM only" is on.
 *
 * What counts as a reminder action:
 *   - dnd5e items whose activation is "legendary" or "lair" (setting "Also detect by activation type").
 *   - Items whose name matches an entry in the world's Reminder list (a world setting, filled from
 *     data/reminders.json: the legendary and lair actions of the 2014 and 2024 Monster Manuals).
 *     In dnd5e a list match for a legendary or lair entry also needs a legendary or lair activation,
 *     so a creature's ordinary "Bite" doesn't count just because the vampire's legendary Bite is listed.
 *   - Items named "... Villain Action ..." and list entries of kind "villain".
 *   - List entries of kind "hit" (traits like Heated Body): matched by name, no activation needed; the
 *     entry's optional `activation` and `requires` (description text) tell same-named features apart.
 *   - List entries of kind "death", "turn", "aura", "bloodied", "damage", "save" and "spell": matched by name,
 *     no activation needed (the optional `activation` / `requires` checks of "hit" entries apply too).
 *   - The item's own setting wins: sheet header button "Reminder" -> Automatic / Legendary / Villain /
 *     Lair / Mythic / When hit / Death trigger / Turn / Aura / Bloodied / Damage / Save / Spell / Never,
 *     or item.setFlag("dxcufgbs-reminders", "kind", <one of KINDS> | "none"). The old Death Trigger Alerts flag
 *     (flags["dxcufgbs-death-trigger"].trigger true / false) still counts when this one isn't set.
 *
 * API: game.modules.get("dxcufgbs-reminders").api (set on ready)
 *   .findReminders(actor)          -> [{ item, kind, cost, entry }] (cost defaults to 1, entry may be null)
 *   .kindOf(item)                  -> { kind, reason, entry, cost }
 *   .legendaryPoints(actor)        -> { value, max } | null (system.resources.legact)
 *   .legendaryResistance(actor)    -> { value, max } | null (system.resources.legres)
 *   .getList()                     -> this world's Reminder list | null
 *   .isListed(nameOrItem)          -> boolean
 *   .hpPathFor(actor)              -> the HP path inside actor.system that the death check watches
 *   .mythicActive(actor, combat?)  -> boolean: its mythic trait triggered in that combat (default: its combat)
 *   .rechargeInfo(item)            -> { min, ready } | null (dnd5e recharge)
 *   .findTriggers(actor) / .alert(actor, items?) / .triggerStatus(item) -> Death Trigger Alerts' names (triggerStatus:
 *                                     { trigger, reason: "always" | "never" | "list" | "none", detail?: entry name })
 *   GM only (players get false / null / nothing):
 *   .remindNow(combat = game.combat) -> Promise<ChatMessage | null>, posts the legendary / villain card now
 *   .markMythicActive(actor, combat?) -> Promise<boolean>, puts its mythic actions on the legendary card
 *   .deathAlert(actor, items?)     -> Promise<ChatMessage | null>, posts the death trigger card now
 *                                     (items: Item[] or findReminders() results; default: its own 0 HP death triggers)
 *   .addToList(itemOrName, kind?)  -> Promise<boolean>
 *   .removeFromList(nameOrItem)    -> Promise<boolean>
 *   .configureItem(item)           -> opens the item's Reminder dialog
 *   .exportList()                  -> downloads reminders-<world id>.json
 *   .importList()                  -> Promise<boolean>, file picker and confirmation, replaces the list
 *   .resetList()                   -> Promise<boolean>, replaces the list with the default one (no confirmation)
 *
 * On world start the active GM adds the default list's new entries to the world's list (setting
 * "Add new actions from the default list"). The list's knownDefaults holds the default ids already
 * offered, so actions the GM removed are not added again.
 */

import { crumb, errorCode, registerDebugRecorder } from "./debug-recorder.js";

const MODULE_ID = "dxcufgbs-reminders";
const LIST_KEY = "ReminderList";
const DEFAULT_LIST_PATH = `modules/${MODULE_ID}/data/reminders.json`;
const KINDS = ["legendary", "villain", "lair", "mythic", "hit", "death", "turn", "aura", "bloodied", "damage", "save", "spell"];
/**
 * Kinds that need no activation and only count through their own check: an attack hit, 0 HP, the start or
 * end of a turn, another creature starting its turn nearby, half HP, damage taken, a saving throw, a spell cast.
 */
const PASSIVE_KINDS = ["hit", "death", "turn", "aura", "bloodied", "damage", "save", "spell"];
/** Kinds whose cards spend legendary points (live cost labels). */
const POINT_KINDS = ["legendary", "villain", "mythic"];
const VILLAIN_NAME = /villain\s+action/i;
/** Card types this module posts (message flag `card`). */
const CARDS = ["turn", "lair", "resist", "hit", "death", "death-save", "turn-traits", "bloodied", "damage", "save", "spell"];
/** Cards that always go to the GM users only, whatever WhisperGM says: legendary / villain / mythic, lair,
 *  legendary resistance and death trigger cards. The other cards follow WhisperGM. */
const GM_ONLY_CARDS = ["turn", "lair", "resist", "death", "death-save"];

/** A value for debug data only if it is one of `allowed`; otherwise `fallback`. Never passes other text on. */
const fixedValue = (value, allowed, fallback = "other") => allowed.includes(value) ? value : fallback;

/** The old Death Trigger Alerts module, now part of this one (its list and item flags are read once). */
const DEATH_MODULE_ID = "dxcufgbs-death-trigger";
const PREV_HP_KEY = "dxrmPrevHp";
/** Death trigger groups as they appear in the default list's deathTriggers (the Trigger.* strings). */
const DEATH_TRIGGERS = [
  "creature_dies_nearby", "you_kill", "marked_target_dies", "ally_or_enemy_zero_hp_nearby",
  "self_would_drop_to_0", "self_dies", "companion_dies", "death_save"
];
/** Death triggers that belong to another creature than the one that dropped (the killer, a caster nearby...). */
const OTHERS_DEATH_TRIGGERS = ["creature_dies_nearby", "you_kill", "marked_target_dies", "ally_or_enemy_zero_hp_nearby", "companion_dies"];

/** Lair cards already posted, as "combatId:round". */
const lairDone = new Set();
/** Actors (by uuid) that already got a death card while at 0 HP. Cleared when their HP goes above 0. */
const deathAlerted = new Set();
/** Last attacker of each target (target uuid -> { uuid, at }), from dnd5e attack messages: the likely killer. */
const lastAttacker = new Map();
/** Damage taken per actor in the current combat turn (actor uuid -> { key, total }), for Swallow thresholds. */
const turnDamage = new Map();
/** Damage types an actor took since the start of its last turn (actor uuid -> Set), for Regeneration. */
const damageSince = new Map();
/**
 * dnd5e damage calculations by their options object (applyDamage passes the same object to calculateDamage and
 * to the applyDamage hook): options -> Map(actor uuid -> queue of damage types, oldest first). Overlapping
 * applications to one actor each get their own types back, also with a reused options object; preview
 * calculations are never applied and are dropped with their options.
 */
const lastDamageTypes = new WeakMap();
/** Calculations kept per options object and actor (damage previews recalculate on every render). */
const DAMAGE_QUEUE_MAX = 8;
/** Recent HP changes (actor uuid -> "prev:hp:time"), so updateActor and updateToken don't count one twice. */
const lastHpChange = new Map();
/** Recent save reminders (actor uuid + ability -> time): dnd5e may call more than one pre-roll hook. */
const lastSaveCard = new Map();

/** Errors caught in hook handlers on this client, by area (for the debug recorder). */
const hookErrors = {};

/** Count a caught hook error and leave a breadcrumb (a fixed error code only, never the message). */
function noteError(area, err) {
  hookErrors[area] = (hookErrors[area] ?? 0) + 1;
  crumb("hook.error", { area, error: errorCode(err) });
}

/* -------------------------------------------- */
/*  Settings                                    */
/* -------------------------------------------- */

class ExportListMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    exportList();
    return this;
  }
}

class ImportListMenu extends foundry.applications.api.ApplicationV2 {
  async render() {
    importListFlow();
    return this;
  }
}

Hooks.once("init", () => {
  const reg = (key, data) => game.settings.register(MODULE_ID, key, {
    name: `DXRM.Settings.${key}.Name`,
    hint: `DXRM.Settings.${key}.Hint`,
    scope: "world",
    config: true,
    ...data
  });

  game.settings.register(MODULE_ID, LIST_KEY, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: () => { listCache = null; }
  });

  // Set once the old Death Trigger Alerts list of this world has been moved into the Reminder list.
  game.settings.register(MODULE_ID, "DeathMigrated", {
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });

  game.settings.registerMenu(MODULE_ID, "ExportList", {
    name: "DXRM.Settings.ExportList.Name",
    label: "DXRM.Settings.ExportList.Label",
    hint: "DXRM.Settings.ExportList.Hint",
    icon: "fa-solid fa-file-export",
    type: ExportListMenu,
    restricted: true
  });

  game.settings.registerMenu(MODULE_ID, "ImportList", {
    name: "DXRM.Settings.ImportList.Name",
    label: "DXRM.Settings.ImportList.Label",
    hint: "DXRM.Settings.ImportList.Hint",
    icon: "fa-solid fa-file-import",
    type: ImportListMenu,
    restricted: true
  });

  reg("LegendaryReminders", { type: Boolean, default: true });
  reg("AfterPcOnly", { type: Boolean, default: true });
  reg("VillainReminders", { type: Boolean, default: true });
  reg("ResistanceReminders", { type: Boolean, default: true });
  reg("LairReminders", { type: Boolean, default: true });
  reg("HitReminders", { type: Boolean, default: true });
  reg("DeathReminders", { type: Boolean, default: true });
  reg("DeathOthers", { type: Boolean, default: true });
  reg("MythicReminders", { type: Boolean, default: true });
  reg("TurnReminders", { type: Boolean, default: true });
  reg("AuraReminders", { type: Boolean, default: true });
  reg("RechargeReminders", { type: Boolean, default: true });
  reg("BloodiedReminders", { type: Boolean, default: true });
  reg("DamageReminders", { type: Boolean, default: true });
  reg("SaveReminders", { type: Boolean, default: true });
  reg("SpellReminders", { type: Boolean, default: true });
  reg("HpPath", { type: String, default: "" });
  reg("DetectByActivation", { type: Boolean, default: true });
  reg("MergeDefaultList", { type: Boolean, default: true });
  reg("IgnorePlayerOwned", { type: Boolean, default: true });
  reg("WhisperGM", { type: Boolean, default: true });
  reg("DeletePrevious", { type: Boolean, default: true });
  reg("Sound", { type: String, default: `modules/${MODULE_ID}/sounds/reminder-alert.ogg`, filePicker: "audio" });
  reg("Volume", {
    type: Number,
    default: 0.5,
    range: { min: 0, max: 1, step: 0.05 }
  });
  reg("DeathSound", { type: String, default: "sounds/drums.wav", filePicker: "audio" });
});

Hooks.once("ready", async () => {
  const mod = game.modules.get(MODULE_ID);
  if (mod) {
    mod.api = {
      findReminders, remindNow, legendaryPoints, legendaryResistance, kindOf, configureItem,
      getList, isListed, addToList, removeFromList, exportList, importList: importListFlow, resetList,
      deathAlert, hpPathFor, mythicActive: (actor, combat = combatOf(actor)) => mythicActive(combat, actor),
      markMythicActive, rechargeInfo,
      // Names from Dxcufgb's Death Trigger Alerts, so its macros keep working.
      findTriggers: actor => findReminders(actor).filter(r => r.kind === "death").map(r => r.item),
      alert: deathAlert,
      triggerStatus
    };
  }
  try {
    await ensureList();
    await migrateDeathList();
  } catch (err) {
    noteError("ensureList", err);
    console.error(`${MODULE_ID} | ensureList`, err);
  }
  if (isResponsibleGM() && deathModuleActive()) ui.notifications.warn(t("Notify.DeathModuleActive"), { permanent: true });
  game.socket?.on(SOCKET, onSocket);
  registerDebugRecorder(debugSnapshot);
});

/* -------------------------------------------- */
/*  Debug Recorder (optional)                   */
/* -------------------------------------------- */

/** Count values of one field over an array, e.g. { legendary: 3, lair: 1 }. Unknown values count as "other". */
function countBy(items, field, allowed) {
  const out = {};
  for (const item of items) {
    const value = item?.[field];
    const key = allowed.includes(value) ? value : "other";
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

/**
 * Runtime state for Dxcufgb's Debug Recorder: counts, booleans and this module's own fixed values only.
 * No creature, item or user names, no list entry text, uuids, image or sound paths.
 */
function debugSnapshot() {
  const list = getList();
  const features = list?.features ?? [];
  const combat = game.combat ?? null;
  const cards = {};
  for (const message of game.messages ?? []) {
    const card = message.getFlag?.(MODULE_ID, "card");
    if (!card) continue;
    const key = fixedValue(card, CARDS);
    cards[key] = (cards[key] ?? 0) + 1;
  }

  let combatInfo = null;
  if (combat) {
    const eligible = eligibleCombatants(combat);
    const reminders = Object.fromEntries(KINDS.map(kind => [kind, 0]));
    let withLegendaryPool = 0;
    let withResistance = 0;
    let withLair = 0;
    for (const combatant of eligible) {
      const actor = combatant.actor;
      if (legendaryPoints(actor)) withLegendaryPool++;
      if (legendaryResistance(actor)) withResistance++;
      if (hasLair(actor) && getProp(actor?.system ?? {}, "resources.lair")) withLair++;
      for (const r of findReminders(actor)) if (r.kind in reminders) reminders[r.kind]++;
    }
    combatInfo = {
      started: !!combat.started,
      round: combat.round ?? 0,
      combatants: combat.combatants.size,
      eligible: eligible.length,
      pcs: combat.combatants.filter(isPcCombatant).length,
      withLegendaryPool,
      withResistance,
      withLair,
      reminders,
      villainUsed: Object.keys(combat.getFlag(MODULE_ID, VILLAIN_FLAG) ?? {}).length
    };
  }

  return {
    ready: true,
    isGM: game.user.isGM,
    responsibleGM: isResponsibleGM(),
    gmsActive: game.users.filter(u => u.isGM && u.active).length,
    system: game.system.id === "dnd5e" ? "dnd5e" : "other",
    // Only a plain numeric version ("5.1.4"), never other text from the package.
    systemVersion: game.system.id === "dnd5e" && /^\d+(\.\d+){0,3}$/.test(String(game.system.version)) ? game.system.version : null,
    list: list ? {
      version: Number.isFinite(list.version) ? list.version : null,
      entries: features.length,
      byKind: countBy(features, "kind", KINDS),
      byEdition: countBy(features, "edition", ["2014", "2024", "custom"]),
      byMatch: countBy(features, "match", ["exact", "contains", undefined]),
      custom: features.filter(f => String(f?.id ?? "").startsWith("custom-")).length,
      withoutId: features.filter(f => !f?.id).length,
      knownDefaults: Array.isArray(list.knownDefaults) ? list.knownDefaults.length : null,
      cacheBuilt: listCache !== null,
      cacheSize: listCache?.length ?? 0
    } : null,
    lairDone: lairDone.size,
    combat: combatInfo,
    combats: game.combats?.size ?? 0,
    cardsInChat: cards,
    socket: { ...socketStats },
    hookErrors: { ...hookErrors }
  };
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

const getProp = (obj, path) => foundry.utils.getProperty(obj, path);
const setting = key => game.settings.get(MODULE_ID, key);
const t = (key, data) => data ? game.i18n.format(`DXRM.${key}`, data) : game.i18n.localize(`DXRM.${key}`);
const DialogV2 = () => foundry.applications.api.DialogV2;

function escapeHTML(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Only one client (the active GM) posts the turn cards. */
function isResponsibleGM() {
  return game.user.isGM && (game.users.activeGM?.isSelf ?? true);
}

/** Every GM user (the recipients of the GM-only cards). */
function gmTargets() {
  return game.users.filter(u => u.isGM).map(u => u.id);
}

/** The GM users while WhisperGM is on; nobody (a public card) while it is off. */
function whisperTargets() {
  return setting("WhisperGM") ? gmTargets() : [];
}

/** Who a card of this type is whispered to: GM_ONLY_CARDS always to the GMs, the others by WhisperGM. */
function cardTargets(card) {
  return GM_ONLY_CARDS.includes(card) ? gmTargets() : whisperTargets();
}

/** Is a card of this type whispered (for the debug recorder)? */
const cardWhispered = card => GM_ONLY_CARDS.includes(card) || !!setting("WhisperGM");

/** { value, max } of a resource pool, or null when the system has none. */
function pool(actor, key) {
  const res = getProp(actor?.system ?? {}, `resources.${key}`);
  if (!res || typeof res !== "object") return null;
  const max = Number(res.max);
  if (!Number.isFinite(max) || max <= 0) return null;
  const value = Number(res.value);
  return { value: Number.isFinite(value) ? value : 0, max };
}

const legendaryPoints = actor => pool(actor, "legact");
const legendaryResistance = actor => pool(actor, "legres");

function displayName(actor) {
  return actor?.token?.name ?? actor?.getActiveTokens?.()[0]?.name ?? actor?.name ?? "";
}

function displayImg(actor) {
  return actor?.token?.texture?.src ?? actor?.img ?? "icons/svg/mystery-man.svg";
}

/* -------------------------------------------- */
/*  The Reminder list                           */
/* -------------------------------------------- */

let listCache = null;

function getList() {
  const data = game.settings.get(MODULE_ID, LIST_KEY);
  return data && Array.isArray(data.features) ? data : null;
}

function normalizeName(str) {
  return String(str ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’ʼ`]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Wing Attack (Costs 2 Actions)" -> "wing attack". */
function withoutParens(str) {
  return str.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
}

function compileEntry(entry) {
  const aliases = Array.isArray(entry?.aliases) ? entry.aliases : [];
  const names = [entry?.name, ...aliases].map(normalizeName).filter(Boolean);
  return { entry, names, bases: names.map(withoutParens), contains: entry?.match === "contains" };
}

function entryMatches(compiled, itemName) {
  const name = normalizeName(itemName);
  if (!name) return false;
  if (compiled.contains) return compiled.bases.some(b => b && name.includes(b));
  const base = withoutParens(name);
  return compiled.names.some((n, i) => {
    const b = compiled.bases[i];
    return name === n || name === b || (base && (base === n || base === b));
  });
}

function compiledList() {
  listCache ??= (getList()?.features ?? []).map(compileEntry);
  return listCache;
}

const nameOf = nameOrItem => typeof nameOrItem === "string" ? nameOrItem : nameOrItem?.name;

function findEntries(nameOrItem) {
  const name = nameOf(nameOrItem);
  return compiledList().filter(c => entryMatches(c, name)).map(c => c.entry);
}

function isListed(nameOrItem) {
  const name = nameOf(nameOrItem);
  return compiledList().some(c => entryMatches(c, name));
}

async function saveList(data) {
  await game.settings.set(MODULE_ID, LIST_KEY, data);
  listCache = null;
}

async function loadDefaultList() {
  try {
    const res = await fetch(foundry.utils.getRoute(DEFAULT_LIST_PATH), { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data?.features)) throw new Error("no features array");
    return data;
  } catch (err) {
    console.error(`${MODULE_ID} | could not load ${DEFAULT_LIST_PATH}`, err);
    ui.notifications.error(t("Notify.ListLoadFailed"));
    return null;
  }
}

function customEntry(name, { item = null, kind = "legendary" } = {}) {
  const slug = (name.slugify?.({ strict: true }) || "item").slice(0, 40);
  return {
    id: `custom-${slug}-${foundry.utils.randomID(4)}`,
    name: name.trim(),
    kind,
    cost: null,
    edition: "custom",
    source: "custom",
    creatures: item?.actor ? [item.actor.name] : [],
    limit: null,
    effect: "",
    match: "exact",
    confirmed: true,
    addedFrom: item?.uuid ?? null
  };
}

/** Remember every default entry as offered, so a later merge doesn't bring back removed ones. */
function withKnownDefaults(data) {
  data.knownDefaults = data.features.map(f => f?.id).filter(Boolean);
  return data;
}

/**
 * Add the default list's new entries to a world's list. Each default entry (by id) is offered once:
 * entries the GM removed or edited stay that way. Without `knownDefaults` (lists from before this, or
 * imported files) the entries already in the list count as offered.
 * @returns {{data: object, added: object[], changed: boolean}}
 */
function mergeDefaults(current, defaults) {
  const data = foundry.utils.deepClone(current);
  const hadKnown = Array.isArray(data.knownDefaults);
  const known = new Set(hadKnown ? data.knownDefaults : data.features.map(f => f?.id).filter(Boolean));
  const ids = new Set(data.features.map(f => f?.id).filter(Boolean));
  // Bundled entries count by id only (same-named variants such as the Tarrasque's Swallow stay apart);
  // the name check is for the GM's own entries (ids the default list doesn't have).
  const defaultIds = new Set((defaults?.features ?? []).map(f => f?.id).filter(Boolean));
  const sameEntry = entry => data.features.some(f => !defaultIds.has(f?.id)
    && normalizeName(f?.name) === normalizeName(entry.name) && (f?.kind ?? "legendary") === (entry.kind ?? "legendary"));

  const added = [];
  for (const entry of defaults?.features ?? []) {
    if (!entry?.id || typeof entry.name !== "string" || known.has(entry.id)) continue;
    known.add(entry.id);
    // Already there (same id, or the GM added the same action by hand): nothing to add.
    if (ids.has(entry.id) || sameEntry(entry)) continue;
    const copy = foundry.utils.deepClone(entry);
    data.features.push(copy);
    added.push(copy);
  }

  let kindsAdded = false;
  if (defaults?.kinds && typeof defaults.kinds === "object") {
    data.kinds = data.kinds && typeof data.kinds === "object" ? data.kinds : {};
    for (const [key, text] of Object.entries(defaults.kinds)) {
      if (!(key in data.kinds)) {
        data.kinds[key] = text;
        kindsAdded = true;
      }
    }
  }

  const knownChanged = !hadKnown || known.size !== data.knownDefaults.length;
  data.knownDefaults = [...known];
  return { data, added, changed: added.length > 0 || kindsAdded || knownChanged };
}

/** On world start: create the list from the default one, or add the default list's new entries to it. */
async function ensureList() {
  if (!isResponsibleGM()) return;
  const current = getList();
  if (current && !setting("MergeDefaultList")) {
    crumb("list.ensure", { result: "mergeOff", entries: current.features.length });
    return;
  }

  const defaults = await loadDefaultList();
  if (!defaults) {
    crumb("list.ensure", { result: "loadFailed", hadList: !!current });
    return;
  }
  if (!current) {
    crumb("list.ensure", { result: "created", entries: defaults.features.length });
    await saveList(withKnownDefaults(defaults));
    ui.notifications.info(t("Notify.ListCreated", { count: defaults.features.length }));
    return;
  }

  const { data, added, changed } = mergeDefaults(current, defaults);
  crumb("list.ensure", { result: changed ? "merged" : "unchanged", added: added.length, entries: data.features.length });
  if (!changed) return;
  await saveList(data);
  if (added.length) {
    ui.notifications.info(t("Notify.ListMerged", { count: added.length, names: added.map(e => e.name).join(", ") }));
  }
}

/** Is the old Death Trigger Alerts module still on? It posts its own death cards, so ours wait. */
function deathModuleActive() {
  return !!game.modules.get(DEATH_MODULE_ID)?.active;
}

/** A world setting stored by another (possibly disabled) module, parsed, or null. */
function storedWorldSetting(key) {
  try {
    const doc = game.settings.storage.get("world")?.getSetting?.(key);
    if (!doc) return null;
    let value = doc.value;
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch { return null; }
    }
    return value && typeof value === "object" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Once per world: move the old Death Trigger Alerts list into the Reminder list. The GM's own entries
 * come over as death triggers, and default death triggers the GM had removed there are removed here too
 * (they are already in knownDefaults, so they don't come back). Item flags of the old module are read
 * directly by kindOf, so they need no migration.
 */
/**
 * Death Trigger Alerts' settings that the GM changed in this world, copied once to the matching Reminders
 * settings (only where Reminders still has its default, so nothing set here is overwritten).
 */
async function migrateDeathSettings() {
  const pairs = [["HpPath", "HpPath"], ["IgnorePlayerOwned", "IgnorePlayerOwned"], ["Sound", "DeathSound"], ["Volume", "Volume"]];
  let moved = 0;
  for (const [from, to] of pairs) {
    const value = storedWorldValue(`${DEATH_MODULE_ID}.${from}`);
    if (value === undefined) continue;
    const config = game.settings.settings.get(`${MODULE_ID}.${to}`);
    if (!config || storedWorldValue(`${MODULE_ID}.${to}`) !== undefined) continue;
    if (typeof value !== typeof config.default) continue;
    await game.settings.set(MODULE_ID, to, value);
    moved++;
  }
  crumb("death.settings", { moved });
}

/** A stored world setting's raw value, or undefined when it was never saved. */
function storedWorldValue(key) {
  try {
    const doc = game.settings.storage.get("world")?.getSetting?.(key);
    if (!doc) return undefined;
    let value = doc.value;
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch { /* plain text */ }
    }
    return value ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Worlds that used Death Trigger Alerts before it had a list (< 1.2.0) only have its "Keywords" setting
 * (comma separated feature names). They come over as "contains" death triggers, like that module did.
 */
function legacyDeathKeywords() {
  const raw = storedWorldValue(`${DEATH_MODULE_ID}.Keywords`);
  const names = String(raw ?? "").split(",").map(s => s.trim()).filter(Boolean);
  if (!names.length) return null;
  // legacy: there was no list, so no default death trigger counts as removed by the GM.
  return { legacy: true, version: 1, features: names.map(name => ({ id: `keyword-${name.slugify?.({ strict: true }) || foundry.utils.randomID(8)}`, name, match: "contains" })) };
}

async function migrateDeathList() {
  if (!isResponsibleGM() || setting("DeathMigrated")) return;
  const current = getList();
  if (!current) return; // no list yet (the default list failed to load): try again on the next start

  await migrateDeathSettings();
  const old = storedWorldSetting(`${DEATH_MODULE_ID}.TriggerList`)
    ?? legacyDeathKeywords();
  if (Array.isArray(old?.features)) {
    const defaults = await loadDefaultList();
    if (!defaults) return;
    // Read the list again after the awaits above, so a change made meanwhile isn't saved over.
    // From here to saveList nothing awaits.
    const latest = getList();
    if (!latest) return;
    const data = foundry.utils.deepClone(latest);
    // knownDefaults as mergeDefaults reads it: a list without one counts its own ids as offered.
    const hadKnown = Array.isArray(data.knownDefaults);
    const knownDefaults = new Set(hadKnown ? data.knownDefaults : data.features.map(f => f?.id).filter(Boolean));
    const knownBefore = knownDefaults.size;
    const oldIds = new Set(old.features.map(f => f?.id).filter(Boolean));
    const oldVersion = Number.isInteger(Number(old.version)) && Number(old.version) > 0 ? Number(old.version) : 1;
    const defaultDeath = defaults.features.filter(f => f?.kind === "death" && String(f.id ?? "").startsWith("death-"));
    const oldIdOf = entry => entry.id.slice("death-".length);
    const defaultOldIds = new Set(defaultDeath.map(oldIdOf));

    // Default death triggers that the old list had been offered but no longer has: the GM removed them.
    const removed = new Set(old.legacy ? [] : defaultDeath
      .filter(f => !oldIds.has(oldIdOf(f)) && (Number(f.deathListVersion) || 1) <= oldVersion)
      .map(f => f.id));
    const before = data.features.length;
    data.features = data.features.filter(f => !removed.has(f?.id));
    const removedCount = before - data.features.length;

    // A death entry with this name covers the old one, unless only "exact" covers a "contains" keyword.
    // For a bundled default (bundled = true) only its id and the GM's own entries count, like in mergeDefaults:
    // the other edition's same-named default (Searing Vengeance 2014 / 2024) doesn't cover it.
    const defaultIds = new Set(defaults.features.map(f => f?.id).filter(Boolean));
    const covered = (id, entry, bundled = false) => data.features.some(f => f?.id === id
      || (f?.kind === "death" && !(bundled && defaultIds.has(f?.id))
        && normalizeName(f?.name) === normalizeName(entry.name)
        && (f?.match === "contains" || entry.match !== "contains")));

    // Everything else in the old list (added from items, imported) comes over as a death trigger.
    const added = [];
    for (const entry of old.features) {
      if (!entry || typeof entry !== "object" || typeof entry.name !== "string" || !entry.name.trim()) continue;
      if (entry.id && defaultOldIds.has(entry.id)) {
        // A default death trigger the old list kept: normally merged by ensureList already. With
        // "Add new actions from the default list" off it never was, so bring that default entry over
        // (unless this list was offered it and the GM removed it).
        const def = defaultDeath.find(f => oldIdOf(f) === entry.id);
        if (!def || knownDefaults.has(def.id) || covered(def.id, def, true)) continue;
        data.features.push(foundry.utils.deepClone(def));
        knownDefaults.add(def.id);
        added.push(def.name);
        continue;
      }
      const id = `death-${entry.id ?? foundry.utils.randomID(8)}`;
      if (covered(id, entry)) continue;
      const copy = foundry.utils.deepClone(entry);
      copy.featureType = copy.type ?? null;
      delete copy.type;
      delete copy.listVersion;
      Object.assign(copy, { id, kind: "death", cost: null, creatures: copy.owner ? [copy.owner] : [] });
      data.features.push(copy);
      added.push(copy.name);
    }

    // Defaults the GM had removed in the old list stay removed when new defaults are merged later.
    for (const id of removed) knownDefaults.add(id);
    data.knownDefaults = [...knownDefaults];
    const knownChanged = !hadKnown || knownDefaults.size !== knownBefore;

    if (removedCount || added.length || knownChanged) await saveList(data);
    if (removedCount || added.length) {
      ui.notifications.info(t("Notify.DeathMigrated", { added: added.length, removed: removedCount }));
    }
  }
  await game.settings.set(MODULE_ID, "DeathMigrated", true);
}

async function addToList(item, kind) {
  if (!game.user.isGM) return false;
  const name = String(nameOf(item) ?? "").trim();
  if (!name || isListed(name)) return false;

  const realItem = typeof item === "string" ? null : item;
  kind ??= (realItem && activationKind(realItem)?.kind) ?? (VILLAIN_NAME.test(name) ? "villain" : "legendary");
  const data = foundry.utils.deepClone(getList()) ?? await loadDefaultList() ?? { version: 1, kinds: {}, features: [] };
  data.features.push(customEntry(name, { item: realItem, kind }));
  crumb("list.add", { kind: fixedValue(kind, KINDS), fromItem: !!realItem, entries: data.features.length });

  await saveList(data);
  ui.notifications.info(t("Notify.Added", { item: name }));
  return true;
}

/** Remove entries with this name (exact ones first; "contains" ones only if no exact entry matched). */
async function removeFromList(nameOrItem) {
  if (!game.user.isGM) return false;
  const name = nameOf(nameOrItem);
  const current = getList();
  if (!name || !current) return false;

  const data = foundry.utils.deepClone(current);
  const before = data.features.length;
  const matching = data.features.map(compileEntry).filter(c => entryMatches(c, name));
  const exact = matching.filter(c => !c.contains);
  const doomed = new Set((exact.length ? exact : matching).map(c => c.entry.id ?? c.entry));
  data.features = data.features.filter(entry => !doomed.has(entry.id ?? entry));
  crumb("list.remove", { removed: before - data.features.length, exact: exact.length > 0 });
  if (data.features.length === before) return false;

  await saveList(data);
  ui.notifications.info(t("Notify.Removed", { item: name }));
  return true;
}

function exportList() {
  if (!game.user.isGM) return;
  const data = getList();
  if (!data) {
    ui.notifications.warn(t("Notify.NoList"));
    return;
  }
  crumb("list.export", { entries: data.features.length });
  const file = `reminders-${game.world.id}.json`;
  foundry.utils.saveDataToFile(JSON.stringify(data, null, 2), "application/json", file);
  ui.notifications.info(t("Notify.Exported", { file, count: data.features.length }));
}

function validateImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(t("Import.NotJson"));
  }
  if (!data || typeof data !== "object" || !Array.isArray(data.features)) {
    throw new Error(t("Import.NoFeatures"));
  }
  const bad = data.features.findIndex(f => !f || typeof f !== "object" || typeof f.name !== "string" || !f.name.trim());
  if (bad !== -1) throw new Error(t("Import.BadEntry", { index: bad + 1 }));
  return data;
}

async function pickImportFile() {
  return DialogV2().wait({
    window: { title: t("Import.Title"), icon: "fa-solid fa-file-import" },
    content: `
      <div class="dxrm-import">
        <p>${t("Import.Choose")}</p>
        <div class="form-group">
          <input type="file" name="file" accept=".json,application/json">
        </div>
      </div>`,
    rejectClose: false,
    buttons: [
      {
        action: "next",
        label: t("Import.Next"),
        icon: "fa-solid fa-arrow-right",
        default: true,
        callback: async (event, button) => {
          const file = button.form.elements.file.files?.[0];
          if (!file) {
            ui.notifications.warn(t("Import.NoFile"));
            return null;
          }
          return { name: file.name, text: await foundry.utils.readTextFromFile(file) };
        }
      },
      { action: "cancel", label: game.i18n.localize("Cancel"), icon: "fa-solid fa-xmark" }
    ]
  });
}

async function importListFlow() {
  if (!game.user.isGM) return false;
  const picked = await pickImportFile();
  if (!picked || typeof picked !== "object") return false;

  let data;
  try {
    data = validateImport(picked.text);
  } catch (err) {
    crumb("list.import", { result: "invalid" });
    ui.notifications.error(t("Import.Failed", { error: err.message }));
    return false;
  }

  const currentCount = getList()?.features.length ?? 0;
  const answer = await DialogV2().wait({
    window: { title: t("Import.ConfirmTitle"), icon: "fa-solid fa-triangle-exclamation" },
    content: `
      <div class="dxrm-import-warning">
        <p>${t("Import.Warning", { file: escapeHTML(picked.name), count: data.features.length, current: currentCount })}</p>
        <p><strong>${t("Import.Irreversible")}</strong></p>
        <p>${t("Import.Question")}</p>
      </div>`,
    rejectClose: false,
    buttons: [
      { action: "yes", label: t("Import.Yes"), icon: "fa-solid fa-check" },
      { action: "no", label: t("Import.No"), icon: "fa-solid fa-xmark", default: true }
    ]
  });
  if (answer !== "yes") {
    crumb("list.import", { result: "declined", entries: data.features.length });
    return false;
  }

  crumb("list.import", { result: "replaced", entries: data.features.length, before: currentCount });
  await saveList(data);
  ui.notifications.info(t("Import.Done", { file: picked.name, count: data.features.length }));
  return true;
}

async function resetList() {
  if (!game.user.isGM) return false;
  const data = await loadDefaultList();
  crumb("list.reset", { result: data ? "reset" : "loadFailed", entries: data?.features.length ?? 0 });
  if (!data) return false;
  await saveList(withKnownDefaults(data));
  ui.notifications.info(t("Notify.ListCreated", { count: data.features.length }));
  return true;
}

/* -------------------------------------------- */
/*  Classification                              */
/* -------------------------------------------- */

/** dnd5e activities of an item (4.x+), as an array. */
function activitiesOf(item) {
  const acts = item?.system?.activities;
  if (!acts) return [];
  return typeof acts.values === "function" ? [...acts.values()] : Object.values(acts);
}

/** Does this system describe activations at all (dnd5e)? */
function systemHasActivations(item) {
  return !!item?.system?.activities || !!item?.system?.activation;
}

/**
 * The legendary / lair / mythic activation of an item and its cost, from dnd5e data.
 * @returns {{kind: "legendary"|"lair"|"mythic", cost: number|null}|null}
 */
function activationKind(item) {
  for (const act of activitiesOf(item)) {
    const type = act?.activation?.type;
    if (type === "legendary" || type === "lair" || type === "mythic") {
      const cost = Number(act.activation.value);
      return { kind: type, cost: Number.isFinite(cost) && cost > 0 ? cost : null };
    }
  }
  const legacy = item?.system?.activation; // dnd5e 3.x
  if (legacy?.type === "legendary" || legacy?.type === "lair" || legacy?.type === "mythic") {
    const cost = Number(legacy.cost);
    return { kind: legacy.type, cost: Number.isFinite(cost) && cost > 0 ? cost : null };
  }
  return null;
}

/** The item's description as plain lower-case text, or null when the system has none. */
function descriptionText(item) {
  const desc = item?.system?.description;
  const html = typeof desc === "string" ? desc : desc?.value;
  if (typeof html !== "string" || !html.trim()) return null;
  return normalizeName(html.replace(/<[^>]*>/g, " "));
}

/**
 * Does a "hit" entry apply to this item? Optional entry fields narrow same-named features of other editions:
 * `activation` (dnd5e activation type the item must have, e.g. "reaction") and
 * `requires` (text the item's description must contain, e.g. "melee attack").
 */
function hitEntryApplies(entry, item) {
  if (entry.activation && systemHasActivations(item)) {
    const types = activitiesOf(item).map(a => a?.activation?.type);
    if (item?.system?.activation?.type) types.push(item.system.activation.type);
    if (!types.includes(entry.activation)) return false;
  }
  if (entry.requires) {
    const text = descriptionText(item);
    if (text !== null && !text.includes(normalizeName(entry.requires))) return false;
  }
  return true;
}

/** Does a "hit" reminder trigger on this attack? Entries with attack "any" trigger on ranged hits too. */
function hitTriggers(option, melee) {
  return melee || option.entry?.attack === "any";
}

/** Best list entry for this item: one that names the creature first. */
function bestEntry(entries, actor, item = null) {
  if (!entries.length) return null;
  const who = normalizeName(actor?.name);
  const text = item && entries.length > 1 ? descriptionText(item) : null;
  return entries.find(e => (e.creatures ?? []).some(c => normalizeName(c) === who))
    // Then one whose `requires` text the description really has (the 2024 Searing Vengeance over the 2014 one).
    ?? (text !== null ? entries.find(e => e.requires && text.includes(normalizeName(e.requires))) : null)
    ?? entries[0];
}

/**
 * What kind of reminder action is this item, and why?
 * @returns {{kind: string|null, reason: string, entry?: object, cost?: number|null}}
 *   reason: "flag" | "never" | "villain" | "activation" | "list" | "text" | "none"
 */
function kindOf(item) {
  const flag = item?.getFlag?.(MODULE_ID, "kind");
  const act = activationKind(item);
  const entries = findEntries(item?.name);
  const entriesOf = kind => entries.filter(e => e.kind === kind);
  // "hit" and "death" entries only count through their own checks below, never as a legendary / lair fallback.
  const entry = bestEntry(entries.filter(e => !PASSIVE_KINDS.includes(e.kind)), item?.actor, item);

  if (flag === "none") return { kind: null, reason: "never" };
  if (PASSIVE_KINDS.includes(flag)) {
    return { kind: flag, reason: "flag", entry: bestEntry(entriesOf(flag), item?.actor, item), cost: null };
  }
  if (KINDS.includes(flag)) return { kind: flag, reason: "flag", entry, cost: act?.cost ?? entry?.cost ?? null };

  // The old Death Trigger Alerts item setting: true = always a death trigger, false = never one.
  const oldDeath = oldDeathFlag(item);
  if (oldDeath === true) {
    return { kind: "death", reason: "flag", entry: bestEntry(entriesOf("death"), item?.actor, item), cost: null };
  }

  const villainEntry = entries.find(e => e.kind === "villain");
  if (VILLAIN_NAME.test(item?.name ?? "") || villainEntry) {
    return { kind: "villain", reason: "villain", entry: villainEntry ?? entry, cost: act?.cost ?? (villainEntry ?? entry)?.cost ?? null };
  }

  // Traits that trigger when the creature is hit (Heated Body) need no activation, only the entry's own
  // checks. A legendary or lair activation wins (the 2014 Mummy Lord's legendary Whirlwind of Sand).
  const hitEntries = entries.filter(e => e.kind === "hit" && hitEntryApplies(e, item));
  if (hitEntries.length && !act) {
    return { kind: "hit", reason: "list", entry: bestEntry(hitEntries, item?.actor, item), cost: null };
  }

  // Death triggers (Undead Fortitude, Death Burst) need no activation either; checked at 0 HP.
  const deathEntries = entriesOf("death").filter(e => hitEntryApplies(e, item));
  if (deathEntries.length && !act && oldDeath !== false) {
    return { kind: "death", reason: "list", entry: bestEntry(deathEntries, item?.actor, item), cost: null };
  }

  // The other traits that need no activation (Regeneration, Stench, Lightning Absorption, Magic Resistance...).
  if (!act) {
    for (const kind of ["turn", "aura", "damage", "save", "spell", "bloodied"]) {
      const found = entriesOf(kind).filter(e => hitEntryApplies(e, item));
      if (found.length) return { kind, reason: "list", entry: bestEntry(found, item?.actor, item), cost: null };
    }
  }

  if (act && setting("DetectByActivation")) {
    return { kind: act.kind, reason: "activation", entry, cost: act.cost ?? entry?.cost ?? null };
  }

  if (entry) {
    // In dnd5e a listed legendary / lair name also needs that activation (generic names like "Bite").
    const listed = act ? entries.find(e => e.kind === act.kind) : null;
    if (systemHasActivations(item)) {
      if (listed) return { kind: act.kind, reason: "list", entry: listed, cost: act.cost ?? listed.cost ?? null };
      return { kind: null, reason: "none" };
    }
    return { kind: entry.kind ?? "legendary", reason: "list", entry, cost: entry.cost ?? null };
  }
  // 2024 stat blocks: traits that change while the creature is Bloodied, found by their description.
  if (!act && mentionsOwnBloodied(item)) return { kind: "bloodied", reason: "text", entry: null, cost: null };
  return { kind: null, reason: "none" };
}

/** "While Bloodied, the dragon...", "when it is first Bloodied": about the creature itself, not its target. */
const OWN_BLOODIED = /\bwhile (?:it is |it's )?bloodied\b|\b(?:while|when|if|once|after) (?:it|the (?!target\b|creature\b)[a-z' -]{1,40}?) (?:is|becomes|first becomes|is first) bloodied\b|\bfirst (?:becomes|is) bloodied\b/;

function mentionsOwnBloodied(item) {
  const text = descriptionText(item);
  return !!text && OWN_BLOODIED.test(text);
}

/** The old Death Trigger Alerts flag on an item (read without getFlag: that module may be disabled). */
function oldDeathFlag(item) {
  const value = getProp(item ?? {}, `flags.${DEATH_MODULE_ID}.trigger`);
  return typeof value === "boolean" ? value : undefined;
}

/** All reminder actions on an actor. */
function findReminders(actor) {
  if (!actor?.items) return [];
  const out = [];
  for (const item of actor.items) {
    const status = kindOf(item);
    if (status.kind) out.push({ item, kind: status.kind, cost: status.cost ?? 1, entry: status.entry ?? null });
  }
  return out;
}

/* -------------------------------------------- */
/*  Villain actions: once per combat            */
/* -------------------------------------------- */

const VILLAIN_FLAG = "villainUsed";

function villainUsed(combat, item) {
  if (!combat || !item) return false;
  const used = combat.getFlag(MODULE_ID, VILLAIN_FLAG) ?? {};
  return !!used[villainKey(item)];
}

function villainKey(item) {
  return (item.uuid ?? `${item.actor?.uuid}.${item.id}`).replace(/\./g, "_");
}

async function markVillainUsed(item, combat = game.combat) {
  if (!combat || !item || !game.user.isGM) return;
  if (villainUsed(combat, item)) return;
  crumb("villain.mark", { inActiveCombat: combat === game.combat });
  await combat.setFlag(MODULE_ID, VILLAIN_FLAG, { [villainKey(item)]: true });
}

/** Mark villain actions as used when they are used from anywhere (sheet, card, macro). */
Hooks.on("dnd5e.postUseActivity", activity => {
  try {
    const item = activity?.item;
    if (!item || !game.user.isGM) return;
    if (kindOf(item).kind !== "villain") return;
    const combat = game.combats?.find(c => c.combatants.some(cb => cb.actor?.uuid === item.actor?.uuid)) ?? game.combat;
    markVillainUsed(item, combat);
  } catch (err) {
    noteError("postUseActivity", err);
    console.error(`${MODULE_ID} | postUseActivity`, err);
  }
});

/* -------------------------------------------- */
/*  Mythic actions: after the mythic trait      */
/* -------------------------------------------- */

const MYTHIC_FLAG = "mythicActive";
const actorKey = actor => String(actor?.uuid ?? "").replace(/\./g, "_");

/** Has this creature's mythic trait triggered in this combat (so its mythic actions are on the turn card)? */
function mythicActive(combat, actor) {
  if (!combat || !actor) return false;
  return !!(combat.getFlag(MODULE_ID, MYTHIC_FLAG) ?? {})[actorKey(actor)];
}

async function markMythicActive(actor, combat = game.combat) {
  if (!combat || !actor || !game.user.isGM || mythicActive(combat, actor)) return false;
  await combat.setFlag(MODULE_ID, MYTHIC_FLAG, { [actorKey(actor)]: true });
  return true;
}

/** The combat this actor fights in, or the active one. */
function combatOf(actor) {
  return game.combats?.find(c => c.started && c.combatants.some(cb => cb.actor?.uuid === actor?.uuid)) ?? game.combat ?? null;
}

/** Items that look like the creature's mythic trait (the one that brings its mythic actions). */
function mythicTraitItems(actor) {
  return (actor?.items?.contents ?? [...(actor?.items ?? [])]).filter(i => {
    if (activationKind(i)?.kind === "mythic") return false;
    return /mythic/i.test(i.name ?? "") || !!descriptionText(i)?.includes("mythic trait");
  });
}

/* -------------------------------------------- */
/*  Context menus: Add / Remove                 */
/* -------------------------------------------- */

const MENU_ADD = "DXRM.Context.Add";
const MENU_ADD_DEATH = "DXRM.Context.AddDeath";
const MENU_REMOVE = "DXRM.Context.Remove";

const elementOf = li => (li?.dataset ? li : li?.[0]) ?? null;

function listMenuOptions(resolve) {
  const target = li => {
    try {
      return resolve(li);
    } catch {
      return null;
    }
  };
  return [
    {
      name: MENU_ADD,
      icon: '<i class="fa-solid fa-crown"></i>',
      condition: li => {
        const tg = game.user.isGM && target(li);
        return !!tg?.name && !isListed(tg.name);
      },
      callback: async li => {
        const tg = target(li);
        if (!tg) return;
        const item = await tg.get?.().catch?.(() => null) ?? null;
        await addToList(item ?? tg.name);
      }
    },
    {
      name: MENU_ADD_DEATH,
      icon: '<i class="fa-solid fa-skull"></i>',
      condition: li => {
        const tg = game.user.isGM && target(li);
        return !!tg?.name && !isListed(tg.name);
      },
      callback: async li => {
        const tg = target(li);
        if (!tg) return;
        const item = await tg.get?.().catch?.(() => null) ?? null;
        await addToList(item ?? tg.name, "death");
      }
    },
    {
      name: MENU_REMOVE,
      icon: '<i class="fa-solid fa-crown"></i>',
      condition: li => {
        const tg = game.user.isGM && target(li);
        return !!tg?.name && isListed(tg.name);
      },
      callback: async li => {
        const tg = target(li);
        if (tg) await removeFromList(tg.name);
      }
    }
  ];
}

function addMenuOptions(options, resolve) {
  if (!Array.isArray(options) || options.some(o => o?.name === MENU_ADD)) return;
  options.push(...listMenuOptions(resolve));
}

function resolveDirectoryEntry(app, li) {
  const el = elementOf(li);
  if (!el?.dataset) return null;
  const id = el.dataset.entryId ?? el.dataset.documentId ?? el.dataset.itemId;
  const collection = app?.collection;

  if (id && collection?.metadata && collection.documentName === "Item") {
    const entry = collection.index?.get(id);
    return entry ? { name: entry.name, get: () => collection.getDocument(id) } : null;
  }
  if (id && (collection?.documentName === "Item" || app?.documentName === "Item")) {
    const item = game.items.get(id);
    return item ? { name: item.name, get: async () => item } : null;
  }
  const uuid = el.dataset.uuid ?? el.closest?.("[data-uuid]")?.dataset.uuid;
  const doc = uuid ? fromUuidSync(uuid) : null;
  if (doc?.documentName !== "Item" && !(doc instanceof Item)) return null;
  return { name: doc.name, get: async () => (doc instanceof Item ? doc : fromUuid(uuid)) };
}

for (const hook of [
  "getItemContextOptions",
  "getItemDirectoryEntryContext",
  "getCompendiumEntryContext",
  "getCompendiumContextOptions"
]) {
  Hooks.on(hook, (app, options) => addMenuOptions(options, li => resolveDirectoryEntry(app, li)));
}

Hooks.on("dnd5e.getItemContextOptions", (item, options) => {
  if (!(item instanceof Item)) return;
  addMenuOptions(options, () => ({ name: item.name, get: async () => item }));
});

/* -------------------------------------------- */
/*  Item sheet dialog and card exclusion        */
/* -------------------------------------------- */

function statusText(status) {
  if (status.reason === "never") return t("Status.never");
  if (!status.kind) return t("Status.none");
  return t(`Status.${status.reason}`, { kind: t(`Kind.${status.kind}`), detail: escapeHTML(status.entry?.name ?? "") });
}

async function configureItem(item) {
  if (!game.user.isGM || !item) return;
  const flag = item.getFlag(MODULE_ID, "kind");
  const oldDeath = oldDeathFlag(item);
  const current = flag === "none" ? "never" : KINDS.includes(flag) ? flag : oldDeath === true ? "death" : "auto";

  // What would happen without the item's own setting?
  const auto = kindOf({ name: item.name, actor: item.actor, system: item.system, getFlag: () => undefined });
  const opt = (value, label) =>
    `<option value="${value}" ${value === current ? "selected" : ""}>${label}</option>`;

  const choice = await DialogV2().wait({
    window: { title: t("Item.Title"), icon: "fa-solid fa-crown" },
    content: `
      <div class="dxrm-config">
        <p>${t("Item.Intro", { item: escapeHTML(item.name) })}</p>
        <div class="form-group">
          <label for="dxrm-mode">${t("Item.Mode")}</label>
          <select id="dxrm-mode" name="mode">
            ${opt("auto", t("Item.Auto"))}
            ${opt("legendary", t("Kind.legendary"))}
            ${opt("villain", t("Kind.villain"))}
            ${KINDS.filter(k => k !== "legendary" && k !== "villain").map(k => opt(k, t(`Kind.${k}`))).join("")}
            ${opt("never", t("Item.Never"))}
          </select>
        </div>
        <p class="hint">${t("Item.AutoResult")} ${statusText(auto)}</p>
        ${oldDeath === false && current === "auto" ? `
        <p class="hint">${t("Item.OldDeathNever")}</p>
        <div class="form-group">
          <label><input type="checkbox" name="clearOldDeath"> ${t("Item.ClearOldDeath")}</label>
        </div>` : ""}
      </div>`,
    rejectClose: false,
    buttons: [
      {
        action: "save",
        label: t("Item.Save"),
        icon: "fa-solid fa-check",
        default: true,
        callback: (event, button) => ({
          mode: button.form.elements.mode.value,
          clearOldDeath: !!button.form.elements.clearOldDeath?.checked
        })
      },
      { action: "cancel", label: game.i18n.localize("Cancel"), icon: "fa-solid fa-xmark" }
    ]
  });
  if (!choice || typeof choice !== "object") return;
  const { mode, clearOldDeath } = choice;
  // Automatic kept on an item with the old "never a death trigger" setting keeps that setting, unless cleared.
  const keepOldDeath = oldDeath === false && mode === "auto" && !clearOldDeath;
  if (!mode || (mode === current && (oldDeath === undefined || keepOldDeath))) return;
  crumb("item.configure", { from: current, to: mode, auto: auto.kind ? fixedValue(auto.kind, KINDS) : "none" });

  // Saving replaces the old Death Trigger Alerts setting of the item, if it has one.
  const update = mode === "auto"
    ? { [`flags.${MODULE_ID}.-=kind`]: null }
    : { [`flags.${MODULE_ID}.kind`]: mode === "never" ? "none" : mode };
  if (oldDeath !== undefined && !keepOldDeath) update[`flags.${DEATH_MODULE_ID}.-=trigger`] = null;
  await item.update(update);
  ui.notifications.info(t("Notify.Set", { item: item.name }));
}

async function excludeFromCard(item) {
  const actor = item.actor;
  const baseActor = actor?.isToken ? game.actors.get(actor.id) : null;
  const baseItem = baseActor?.items.get(item.id) ?? null;

  const buttons = [];
  if (actor?.isToken) buttons.push({ action: "token", label: t("Exclude.Token"), icon: "fa-solid fa-user" });
  if (!actor?.isToken || baseItem) {
    buttons.push({ action: "actor", label: t("Exclude.Actor", { actor: (baseActor ?? actor)?.name ?? "" }), icon: "fa-solid fa-users" });
  }
  if (isListed(item.name)) {
    buttons.push({ action: "name", label: t("Exclude.Name", { item: item.name }), icon: "fa-solid fa-globe" });
  }
  buttons.push({ action: "cancel", label: game.i18n.localize("Cancel"), icon: "fa-solid fa-xmark", default: true });

  const choice = await DialogV2().wait({
    window: { title: t("Exclude.Title"), icon: "fa-solid fa-ban" },
    content: `<p>${t("Exclude.Question", { item: escapeHTML(item.name) })}</p>
              <p class="hint">${t("Exclude.Hint")}</p>`,
    classes: ["dxrm-exclude-dialog"],
    rejectClose: false,
    buttons
  });
  if (!choice || choice === "cancel") return false;
  crumb("card.exclude", { choice, tokenActor: !!actor?.isToken });

  if (choice === "token") await item.setFlag(MODULE_ID, "kind", "none");
  else if (choice === "actor") await (baseItem ?? item).setFlag(MODULE_ID, "kind", "none");
  else if (choice === "name") await removeFromList(item.name);
  if (choice !== "name") {
    ui.notifications.info(t(`Exclude.Done.${choice}`, { item: item.name, actor: (baseActor ?? actor)?.name ?? "" }));
  }
  return true;
}

Hooks.on("getHeaderControlsApplicationV2", (app, controls) => {
  const item = app.document;
  if (!game.user.isGM || !(item instanceof Item)) return;
  if (controls.some(c => c.action === "dxrmConfigure")) return;
  app.options.actions ??= {};
  app.options.actions.dxrmConfigure = function () { configureItem(this.document); };
  controls.push({ action: "dxrmConfigure", icon: "fa-solid fa-crown", label: t("Item.Title") });
});

Hooks.on("getItemSheetHeaderButtons", (app, buttons) => {
  if (!game.user.isGM || !(app.document instanceof Item)) return;
  buttons.unshift({
    label: t("Item.Title"),
    class: "dxrm-configure",
    icon: "fa-solid fa-crown",
    onclick: () => configureItem(app.document)
  });
});

/* -------------------------------------------- */
/*  Turn detection                              */
/* -------------------------------------------- */

function eligibleCombatants(combat) {
  const ignorePlayers = setting("IgnorePlayerOwned");
  return combat.combatants.filter(c => c.actor && !c.isDefeated && !(ignorePlayers && c.actor.hasPlayerOwner));
}

/** A player character's combatant: owned by a player. */
const isPcCombatant = c => !!c?.actor?.hasPlayerOwner || !!c?.hasPlayer;

// Foundry V13: fires on every client after the turn or round changes.
Hooks.on("combatTurnChange", (combat, prior, current) => {
  try {
    onTurnChange(combat, prior, current);
  } catch (err) {
    noteError("combatTurnChange", err);
    console.error(`${MODULE_ID} | combatTurnChange`, err);
  }
});

function onTurnChange(combat, prior, current) {
  if (!isResponsibleGM() || !combat?.started) return;
  // Only forward movement; skip going back a turn.
  const forward = (current.round > prior.round) || (current.round === prior.round && current.turn > prior.turn);
  if (!forward) return;

  const priorCombatant = prior.combatantId ? combat.combatants.get(prior.combatantId) : null;
  const currentCombatant = current.combatantId ? combat.combatants.get(current.combatantId) : null;

  if (setting("LairReminders")) checkLair(combat, prior, current, priorCombatant, currentCombatant);

  // Always runs: with the three settings off it only clears the damage windows (damageSince).
  try {
    checkTurnTraits(combat, priorCombatant, currentCombatant,
      current.round !== prior.round || priorCombatant !== currentCombatant);
  } catch (err) {
    noteError("turnTraits", err);
    console.error(`${MODULE_ID} | turn traits`, err);
  }

  if (!setting("LegendaryReminders") && !setting("VillainReminders") && !setting("MythicReminders")) return;
  if (!priorCombatant) {
    crumb("turn.change", { result: "noPrior", round: current.round });
    return;
  }
  if (setting("AfterPcOnly") && !isPcCombatant(priorCombatant)) {
    crumb("turn.change", { result: "notAfterPc", round: current.round });
    return;
  }
  crumb("turn.change", { result: "check", round: current.round, newRound: current.round > prior.round });
  postTurnCard(combat, priorCombatant);
}

/**
 * Collect what each eligible NPC can do right now.
 * @param {Combat} combat
 * @param {Combatant|null} priorCombatant  whose turn just ended (it can't act right after its own turn)
 */
function gatherTurnOptions(combat, priorCombatant = null) {
  const groups = [];
  const wantLegendary = setting("LegendaryReminders");
  const wantVillain = setting("VillainReminders");
  const wantMythic = setting("MythicReminders");

  for (const combatant of eligibleCombatants(combat)) {
    if (priorCombatant && combatant.actor === priorCombatant.actor) continue;
    const actor = combatant.actor;
    const points = legendaryPoints(actor);
    const options = findReminders(actor).filter(r => {
      if (r.kind === "legendary") return wantLegendary;
      if (r.kind === "villain") return wantVillain && !villainUsed(combat, r.item);
      if (r.kind === "mythic") return wantMythic && mythicActive(combat, actor);
      return false;
    });
    if (!options.length) continue;
    // With a legendary pool: only when points remain. Without one (other systems): always remind.
    if (points && points.value <= 0) continue;
    if (points && !options.some(o => o.cost <= points.value)) continue;
    groups.push({ combatant, actor, points, options });
  }
  return groups;
}

async function postTurnCard(combat, priorCombatant) {
  const groups = gatherTurnOptions(combat, priorCombatant);
  crumb("card.post", {
    card: "turn", groups: groups.length, posted: groups.length > 0,
    legendary: groups.reduce((n, g) => n + g.options.filter(o => o.kind === "legendary").length, 0),
    villain: groups.reduce((n, g) => n + g.options.filter(o => o.kind === "villain").length, 0),
    whispered: cardWhispered("turn")
  });
  if (!groups.length) return null;
  await deletePrevious(combat, "turn");

  const after = priorCombatant ? t("Chat.After", { name: escapeHTML(priorCombatant.token?.name ?? priorCombatant.name) }) : "";
  const content = `
    <div class="dxrm-card dxrm-turn">
      <h3 class="dxrm-title"><i class="fa-solid fa-crown"></i> ${t("Chat.TurnTitle")}</h3>
      ${after ? `<p class="dxrm-text">${after}</p>` : ""}
      ${groups.map(renderGroup).join("")}
    </div>`;

  return ChatMessage.implementation.create({
    content,
    speaker: { alias: t("Chat.Speaker") },
    whisper: cardTargets("turn"),
    flags: {
      [MODULE_ID]: {
        card: "turn",
        combatId: combat.id,
        round: combat.round,
        actorUuids: groups.map(g => g.actor.uuid)
      }
    }
  });
}

function pointsLabel(points) {
  return points ? t("Chat.Points", { value: points.value, max: points.max }) : "";
}

function resistanceLabel(actor) {
  const res = legendaryResistance(actor);
  return res ? t("Chat.Resistance", { value: res.value, max: res.max }) : "";
}

function renderGroup({ actor, points, options }) {
  const rows = options.map(o => renderOption(actor, o)).join("");
  const res = resistanceLabel(actor);
  return `
    <div class="dxrm-group" data-actor-uuid="${escapeHTML(actor.uuid)}">
      <div class="dxrm-header">
        <img src="${escapeHTML(displayImg(actor))}" alt="">
        <div class="dxrm-who">
          <strong>${escapeHTML(displayName(actor))}</strong>
          <span class="dxrm-points" data-points>${pointsLabel(points)}</span>
          ${res ? `<span class="dxrm-res" data-resistance>${res}</span>` : ""}
        </div>
      </div>
      <ul class="dxrm-summary">
        ${options.map(o => `<li class="dxrm-${o.kind}" data-item-uuid="${escapeHTML(o.item.uuid)}">
            ${escapeHTML(o.item.name)} <span class="dxrm-cost">${costText(o)}</span></li>`).join("")}
      </ul>
      <details class="dxrm-use-list">
        <summary>${t("Chat.UseAnAction")}</summary>
        ${rows}
      </details>
    </div>`;
}

function costText(option) {
  if (option.kind === "hit") return t(option.entry?.attack === "any" ? "Chat.OnHit" : "Chat.OnMeleeHit");
  if (option.kind === "death") {
    const trigger = option.entry?.trigger;
    return DEATH_TRIGGERS.includes(trigger) ? t(`Trigger.${trigger}`) : t("Chat.OnDeath");
  }
  // List fields can come from an imported file: numbers only as numbers, text escaped.
  const e = option.entry ?? {};
  const range = Number(e.rangeFt);
  const threshold = Number(e.threshold);
  switch (option.kind) {
    case "turn": return t(e.phase === "end" ? "Chat.AtTurnEnd" : "Chat.AtTurnStart");
    case "aura": return range > 0 ? t("Chat.AuraRange", { range }) : t("Chat.Aura");
    case "bloodied": return t("Chat.WhileBloodied");
    case "damage":
      if (threshold > 0) return t("Chat.DamageThreshold", { threshold });
      return Array.isArray(e.damageTypes) && e.damageTypes.length
        ? t("Chat.DamageTypes", { types: escapeHTML(e.damageTypes.map(damageLabel).join(", ")) }) : t("Chat.OnDamage");
    case "save":
      return Array.isArray(e.abilities) && e.abilities.length
        ? t("Chat.SaveAbilities", { abilities: escapeHTML(e.abilities.map(abilityLabel).join(", ")) }) : t("Chat.OnSave");
    case "spell": return range > 0 ? t("Chat.SpellRange", { range }) : t("Chat.OnSpell");
    case "mythic-trait": return t("Chat.MythicTrait");
    case "recharge": return rechargeText(option.item);
  }
  const base = t("Chat.Cost", { cost: escapeHTML(option.cost) });
  return option.kind === "villain" ? `${base} · ${t("Chat.OncePerCombat")}` : base;
}

function renderOption(actor, option) {
  const { item, kind, cost, entry } = option;
  const effect = (entry?.effect ? `<div class="dxrm-effect">${escapeHTML(entry.effect)}</div>` : "")
    + (option.note ? `<div class="dxrm-note">${escapeHTML(option.note)}</div>` : "");
  return `
    <div class="dxrm-option dxrm-${escapeHTML(kind)}" data-item-uuid="${escapeHTML(item.uuid)}" data-kind="${escapeHTML(kind)}" data-cost="${escapeHTML(cost)}">
      <div class="dxrm-row">
        <button type="button" class="dxrm-use" data-item-uuid="${escapeHTML(item.uuid)}">
          <img src="${escapeHTML(item.img)}" alt="">
          <span class="dxrm-name">${escapeHTML(item.name)}</span>
          <span class="dxrm-label" data-label>${costText(option)}</span>
        </button>
        ${kind === "recharge" ? `<button type="button" class="dxrm-recharge" data-item-uuid="${escapeHTML(item.uuid)}"
                data-tooltip="${escapeHTML(t("Chat.RollRecharge"))}"><i class="fa-solid fa-dice-six"></i></button>` : ""}
        <button type="button" class="dxrm-open" data-item-uuid="${escapeHTML(item.uuid)}"
                data-tooltip="${escapeHTML(t("Chat.Open"))}"><i class="fa-solid fa-book-open"></i></button>
        <button type="button" class="dxrm-exclude" data-item-uuid="${escapeHTML(item.uuid)}"
                data-tooltip="${escapeHTML(t("Chat.Exclude"))}"><i class="fa-solid fa-ban"></i></button>
      </div>
      ${effect}
    </div>`;
}

/** Remove earlier cards of this type for this combat, so only the current one stays in chat. */
async function deletePrevious(combat, card) {
  if (!setting("DeletePrevious")) return;
  const old = game.messages.filter(m => {
    const f = m.flags?.[MODULE_ID];
    return f?.card === card && f.combatId === combat.id;
  });
  if (!old.length) return;
  try {
    await ChatMessage.implementation.deleteDocuments(old.map(m => m.id));
  } catch (err) {
    console.warn(`${MODULE_ID} | could not delete old reminder cards`, err);
  }
}

/** Post the legendary / villain card now (macro / API), regardless of whose turn it was. */
async function remindNow(combat = game.combat) {
  if (!game.user.isGM || !combat) return null;
  crumb("api.remindNow", { started: !!combat.started });
  const current = combat.combatant ?? null;
  return postTurnCard(combat, current && isPcCombatant(current) ? null : current);
}

/* -------------------------------------------- */
/*  Lair actions (initiative count 20)          */
/* -------------------------------------------- */

function lairInitiative(actor) {
  const n = Number(getProp(actor?.system ?? {}, "resources.lair.initiative"));
  return Number.isFinite(n) && n > 0 ? n : 20;
}

function hasLair(actor) {
  const lair = getProp(actor?.system ?? {}, "resources.lair");
  // dnd5e: resources.lair.value = "has a lair" (2014 data). Without that field, any lair action counts.
  return lair && typeof lair === "object" && "value" in lair ? !!lair.value : true;
}

function checkLair(combat, prior, current, priorCombatant, currentCombatant) {
  const key = `${combat.id}:${current.round}`;
  if (lairDone.has(key)) return;

  const cur = Number(currentCombatant?.initiative);
  if (!Number.isFinite(cur)) return;
  const newRound = current.round > prior.round;
  const prev = newRound ? Infinity : Number(priorCombatant?.initiative);

  const groups = [];
  for (const combatant of eligibleCombatants(combat)) {
    const actor = combatant.actor;
    if (!hasLair(actor)) continue;
    const count = lairInitiative(actor);
    // Lair actions lose initiative ties: they happen once the order drops below the count.
    const passed = (Number.isFinite(prev) ? prev >= count : true) && cur < count;
    if (!passed) continue;
    const options = findReminders(actor).filter(r => r.kind === "lair");
    if (options.length && !groups.some(g => g.actor === actor)) groups.push({ actor, options, count });
  }
  if (!groups.length) return;
  crumb("card.post", { card: "lair", groups: groups.length, posted: true, newRound, whispered: cardWhispered("lair") });
  lairDone.add(key);
  postLairCard(combat, groups);
}

async function postLairCard(combat, groups) {
  await deletePrevious(combat, "lair");
  const content = `
    <div class="dxrm-card dxrm-lair">
      <h3 class="dxrm-title"><i class="fa-solid fa-dungeon"></i> ${t("Chat.LairTitle")}</h3>
      ${groups.map(({ actor, options, count }) => `
        <div class="dxrm-group" data-actor-uuid="${escapeHTML(actor.uuid)}">
          <div class="dxrm-header">
            <img src="${escapeHTML(displayImg(actor))}" alt="">
            <div class="dxrm-who">
              <strong>${escapeHTML(displayName(actor))}</strong>
              <span class="dxrm-points">${t("Chat.LairCount", { count })}</span>
            </div>
          </div>
          <details class="dxrm-use-list" open>
            <summary>${t("Chat.UseAnAction")}</summary>
            ${options.map(o => renderOption(actor, { ...o, kind: "lair" })).join("")}
          </details>
        </div>`).join("")}
    </div>`;

  return ChatMessage.implementation.create({
    content,
    speaker: { alias: t("Chat.Speaker") },
    whisper: cardTargets("lair"),
    flags: { [MODULE_ID]: { card: "lair", combatId: combat.id, round: combat.round, actorUuids: groups.map(g => g.actor.uuid) } }
  });
}

/* -------------------------------------------- */
/*  Legendary resistance                        */
/* -------------------------------------------- */

/** Was this saving throw a failure? null when the DC isn't known. */
function saveFailed(roll) {
  if (!roll) return null;
  if (typeof roll.isFailure === "boolean" && roll.options?.target !== undefined) return roll.isFailure;
  const target = Number(roll.options?.target ?? roll.options?.dc);
  if (!Number.isFinite(target)) return null;
  return roll.total < target;
}

async function onSaveRolled(actor, roll, ability) {
  if (!game.user.isGM || !setting("ResistanceReminders") || !actor) return;
  if (setting("IgnorePlayerOwned") && actor.hasPlayerOwner) return;
  const res = legendaryResistance(actor);
  if (!res || res.value <= 0) return;
  const failed = saveFailed(roll);
  crumb("resist.save", { failed: failed === null ? "unknown" : failed, uses: res.value, max: res.max });
  if (failed !== true) return;
  crumb("card.post", { card: "resist", groups: 1, posted: true, whispered: cardWhispered("resist") });

  const abilityLabel = CONFIG.DND5E?.abilities?.[ability]?.label ?? String(ability ?? "").toUpperCase();
  const dc = roll.options?.target ?? roll.options?.dc;
  const content = `
    <div class="dxrm-card dxrm-resist">
      <div class="dxrm-header">
        <img src="${escapeHTML(displayImg(actor))}" alt="">
        <h3 class="dxrm-title"><i class="fa-solid fa-shield-halved"></i> ${t("Chat.ResistTitle")}</h3>
      </div>
      <p class="dxrm-text">${t("Chat.ResistText", {
        name: escapeHTML(displayName(actor)), ability: escapeHTML(abilityLabel), total: roll.total, dc: dc ?? "?"
      })}</p>
      <div class="dxrm-row">
        <button type="button" class="dxrm-resist-use" data-actor-uuid="${escapeHTML(actor.uuid)}">
          <i class="fa-solid fa-shield-halved"></i>
          <span>${t("Chat.ResistUse")}</span>
          <span class="dxrm-label" data-resistance>${t("Chat.Resistance", { value: res.value, max: res.max })}</span>
        </button>
      </div>
    </div>`;

  await ChatMessage.implementation.create({
    content,
    speaker: { alias: t("Chat.Speaker") },
    whisper: cardTargets("resist"),
    flags: { [MODULE_ID]: { card: "resist", actorUuids: [actor.uuid] } }
  });
}

// dnd5e 4.x / 5.x
Hooks.on("dnd5e.rollSavingThrow", (rolls, data) => {
  try {
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    onSaveRolled(data?.subject, roll, data?.ability);
  } catch (err) {
    noteError("rollSavingThrow", err);
    console.error(`${MODULE_ID} | rollSavingThrow`, err);
  }
});

// dnd5e 3.x
Hooks.on("dnd5e.rollAbilitySave", (actor, roll, ability) => {
  try {
    onSaveRolled(actor, roll, ability);
  } catch (err) {
    noteError("rollAbilitySave", err);
    console.error(`${MODULE_ID} | rollAbilitySave`, err);
  }
});

/* -------------------------------------------- */
/*  When hit by a melee attack (Heated Body)    */
/* -------------------------------------------- */

/** Is this dnd5e attack a melee attack? null when the message doesn't say. */
function isMeleeAttack(message, roll) {
  // A thrown melee weapon is a ranged attack.
  if (/thrown/i.test(String(roll?.options?.attackMode ?? ""))) return false;
  const flags = message.flags?.dnd5e ?? {};
  const activity = message.getAssociatedActivity?.()
    ?? (flags.activity?.uuid ? fromUuidSync(flags.activity.uuid, { strict: false }) : null);
  const type = activity?.attack?.type?.value; // dnd5e 4.x+: "melee" | "ranged"
  if (type) return type === "melee";
  const item = activity?.item ?? message.getAssociatedItem?.() ?? null;
  const action = item?.system?.actionType; // dnd5e 3.x: "mwak" | "msak" | "rwak" | "rsak"
  if (action) return action === "mwak" || action === "msak";
  return null;
}

/** Does the attack roll hit this AC? null when the AC isn't known. */
function attackHits(roll, ac) {
  if (roll.isFumble === true) return false; // natural 1
  if (roll.isCritical === true) return true; // natural 20 (or the attacker's crit range)
  const target = Number(ac);
  if (ac === null || ac === undefined || !Number.isFinite(target)) return null;
  return roll.total >= target;
}

/** The attacker of an attack message, for the card text. */
function attackerName(message) {
  const actor = ChatMessage.implementation.getSpeakerActor?.(message.speaker);
  return message.speaker?.alias || displayName(actor) || message.alias || "";
}

// Fires on every client: only the active GM posts.
Hooks.on("createChatMessage", message => {
  try {
    onAttackMessage(message);
  } catch (err) {
    noteError("attackMessage", err);
    console.error(`${MODULE_ID} | attack message`, err);
  }
});

function onAttackMessage(message) {
  if (!isResponsibleGM()) return;
  const flags = message.flags?.dnd5e;
  if (flags?.roll?.type !== "attack") return;
  const targets = Array.isArray(flags.targets) ? flags.targets : [];
  if (!targets.length) return;
  const roll = message.rolls?.[0];
  if (!roll || !Number.isFinite(roll.total)) return;
  // Remember the attacker of each target it didn't miss: the likely killer for "when it kills a creature"
  // death triggers (an unknown AC counts, a known miss doesn't).
  const attacker = ChatMessage.implementation.getSpeakerActor?.(message.speaker);
  if (attacker?.uuid) {
    for (const target of targets) {
      if (target?.uuid && attackHits(roll, target.ac) !== false) lastAttacker.set(target.uuid, { uuid: attacker.uuid, at: Date.now() });
    }
  }
  if (!setting("HitReminders")) return;
  const melee = isMeleeAttack(message, roll) === true;

  const ignorePlayers = setting("IgnorePlayerOwned");
  const groups = [];
  for (const target of targets) {
    if (attackHits(roll, target?.ac) !== true) continue;
    const actor = target?.uuid ? fromUuidSync(target.uuid, { strict: false }) : null;
    if (!(actor instanceof Actor)) continue;
    if (ignorePlayers && actor.hasPlayerOwner) continue;
    if (groups.some(g => g.actor === actor)) continue;
    const options = findReminders(actor).filter(r => r.kind === "hit" && hitTriggers(r, melee));
    if (options.length) groups.push({ actor, options, ac: target.ac });
  }
  crumb("hit.check", { targets: targets.length, melee, groups: groups.length });
  if (groups.length) {
    crumb("card.post", { card: "hit", groups: groups.length, posted: true, whispered: cardWhispered("hit") });
    postHitCard(message, roll, groups, melee);
  }
}

async function postHitCard(message, roll, groups, melee) {
  const attacker = escapeHTML(attackerName(message));
  const content = `
    <div class="dxrm-card dxrm-hit">
      <h3 class="dxrm-title"><i class="fa-solid fa-burst"></i> ${t(melee ? "Chat.HitTitle" : "Chat.HitTitleAny")}</h3>
      ${groups.map(({ actor, options, ac }) => `
        <div class="dxrm-group" data-actor-uuid="${escapeHTML(actor.uuid)}">
          <div class="dxrm-header">
            <img src="${escapeHTML(displayImg(actor))}" alt="">
            <div class="dxrm-who">
              <strong>${escapeHTML(displayName(actor))}</strong>
            </div>
          </div>
          <p class="dxrm-text">${t(melee ? "Chat.HitText" : "Chat.HitTextAny", {
            name: escapeHTML(displayName(actor)), attacker, total: roll.total, ac: escapeHTML(ac)
          })}</p>
          ${options.map(o => renderOption(actor, { ...o, kind: "hit" })).join("")}
        </div>`).join("")}
    </div>`;

  return ChatMessage.implementation.create({
    content,
    speaker: { alias: t("Chat.Speaker") },
    whisper: cardTargets("hit"),
    flags: { [MODULE_ID]: { card: "hit", actorUuids: groups.map(g => g.actor.uuid) } }
  });
}

/** Spend one legendary resistance: through the actor's Legendary Resistance item if it has one. */
async function useResistance(actor) {
  const res = legendaryResistance(actor);
  if (!res || res.value <= 0) {
    ui.notifications.warn(t("Notify.NoResistance", { name: displayName(actor) }));
    return;
  }
  const item = actor.items.find(i => /legendary resistance/i.test(i.name) && activitiesOf(i).length);
  if (item && typeof item.use === "function") {
    const result = await item.use();
    if (!result) {
      crumb("resist.use", { result: "cancelled" });
      return; // the GM cancelled the usage dialog
    }
    if ((legendaryResistance(actor)?.value ?? res.value) < res.value) {
      crumb("resist.use", { result: "item" });
      return; // the system spent it
    }
    // The item was used but consumes nothing: spend the use by hand below.
  }
  crumb("resist.use", { result: "manual", hadItem: !!item });
  await actor.update({ "system.resources.legres.value": res.value - 1 });
  ui.notifications.info(t("Notify.ResistanceUsed", { name: displayName(actor), value: res.value - 1, max: res.max }));
}

/* -------------------------------------------- */
/*  Helpers: tokens, distance, generic cards    */
/* -------------------------------------------- */

/** The actor's token on the canvas, or null. */
function tokenOf(actor) {
  const placeable = actor?.token?.object ?? actor?.getActiveTokens?.()[0] ?? null;
  return placeable?.document ? placeable : null;
}

/**
 * Distance in grid units (feet) between two actors' tokens, roughly edge to edge, or null when it can't be
 * measured (no canvas, a token missing or on another scene).
 */
function distanceBetween(a, b) {
  try {
    if (typeof canvas === "undefined" || !canvas?.ready || !canvas.grid) return null;
    const ta = tokenOf(a);
    const tb = tokenOf(b);
    if (!ta || !tb || ta.document.parent !== canvas.scene || tb.document.parent !== canvas.scene) return null;
    const d = canvas.grid.measurePath([ta.center, tb.center]).distance;
    const size = tok => Math.max(Number(tok.document.width) || 1, Number(tok.document.height) || 1);
    const edge = ((size(ta) - 1) + (size(tb) - 1)) * (Number(canvas.grid.distance) || 5) / 2;
    return Number.isFinite(d) ? Math.max(0, d - edge) : null;
  } catch {
    return null;
  }
}

/** Within range? Without a range, or when it can't be measured, yes (one reminder too many beats a missed one). */
function withinRange(a, b, range) {
  const r = Number(range);
  if (!Number.isFinite(r) || r <= 0) return true;
  const d = distanceBetween(a, b);
  return d === null || d <= r;
}

/** On different sides: one has a player owner and the other doesn't. */
const opposed = (a, b) => !!a?.hasPlayerOwner !== !!b?.hasPlayerOwner;

/**
 * On the same side: by the tokens' disposition when both have a token on the canvas (friendly with friendly,
 * hostile with hostile; secret tokens are nobody's ally), otherwise by player ownership.
 */
function allied(a, b) {
  const da = Number(tokenOf(a)?.document?.disposition);
  const db = Number(tokenOf(b)?.document?.disposition);
  if (Number.isFinite(da) && Number.isFinite(db)) {
    const secret = globalThis.CONST?.TOKEN_DISPOSITIONS?.SECRET ?? -2;
    return da === db && da !== secret;
  }
  return !opposed(a, b);
}

/** Other living actors around: the combatants of the actor's combat and the tokens on the canvas. */
function otherActors(actor) {
  const seen = new Map();
  const add = other => {
    if (!other?.uuid || other.uuid === actor?.uuid || seen.has(other.uuid)) return;
    if ((currentHp(other) ?? 1) <= 0) return;
    seen.set(other.uuid, other);
  };
  for (const c of combatOf(actor)?.combatants ?? []) if (!c.isDefeated) add(c.actor);
  if (typeof canvas !== "undefined" && canvas?.ready) for (const tok of canvas.tokens?.placeables ?? []) add(tok.actor);
  return [...seen.values()];
}

const damageLabel = type => globalThis.CONFIG?.DND5E?.damageTypes?.[type]?.label ?? String(type ?? "");
const abilityLabel = key => globalThis.CONFIG?.DND5E?.abilities?.[key]?.label ?? String(key ?? "").toUpperCase();

/**
 * Post a card with one group per actor.
 * @param {string} card   flag and CSS name ("turn-traits", "bloodied", ...)
 * @param {object[]} groups  [{ actor, text?, options, extra? }]; text and extra are HTML the caller escaped
 */
async function postGroupsCard(card, icon, title, groups, flags = {}) {
  if (!groups.length) return null;
  crumb("card.post", { card: fixedValue(card, CARDS), groups: groups.length, posted: true, whispered: cardWhispered(card) });
  const content = `
    <div class="dxrm-card dxrm-${card}">
      <h3 class="dxrm-title"><i class="fa-solid ${icon}"></i> ${title}</h3>
      ${groups.map(g => `
        <div class="dxrm-group" data-actor-uuid="${escapeHTML(g.actor.uuid)}">
          <div class="dxrm-header">
            <img src="${escapeHTML(displayImg(g.actor))}" alt="">
            <div class="dxrm-who"><strong>${escapeHTML(displayName(g.actor))}</strong></div>
          </div>
          ${g.text ? `<p class="dxrm-text">${g.text}</p>` : ""}
          ${g.options.map(o => renderOption(g.actor, o)).join("")}
          ${g.extra ?? ""}
        </div>`).join("")}
    </div>`;

  return ChatMessage.implementation.create({
    content,
    speaker: { alias: t("Chat.Speaker") },
    whisper: cardTargets(card),
    flags: { [MODULE_ID]: { card, actorUuids: groups.map(g => g.actor.uuid), ...flags } }
  });
}

/* -------------------------------------------- */
/*  Start / end of turn: traits, recharge, auras */
/* -------------------------------------------- */

/** Can this combatant's own traits remind (alive, and not a player's creature when those are skipped)? */
function ownTurnEligible(combatant) {
  const actor = combatant?.actor;
  if (!actor || combatant.isDefeated) return false;
  return !(setting("IgnorePlayerOwned") && actor.hasPlayerOwner);
}

/** Damage types taken since the start (or end) of the creature's last turn, recorded when dnd5e applied them. */
function takenSince(actor, phase) {
  return damageSince.get(actor?.uuid)?.[phase] ?? new Set();
}

/** Turn trait option with its note: Regeneration stopped by fire, Berserk at low HP. */
function turnTraitOption(actor, option, phase) {
  const entry = option.entry ?? {};
  const stop = Array.isArray(entry.stopTypes) ? entry.stopTypes : [];
  const taken = takenSince(actor, phase);
  const stopped = stop.filter(type => taken.has(type));
  let note = "";
  if (stopped.length) note = t("Chat.TraitStopped", { types: stopped.map(damageLabel).join(", ") });
  else if (Number(entry.hpAtMost) > 0) note = t("Chat.TraitLowHp", { hp: currentHp(actor) ?? "?", max: entry.hpAtMost });
  return { ...option, note };
}

/** Berserk-style traits only apply at or below their HP. */
function hpConditionMet(actor, entry) {
  const limit = Number(entry?.hpAtMost);
  if (!Number.isFinite(limit) || limit <= 0) return true;
  const hp = currentHp(actor);
  return hp === null || hp <= limit;
}

/**
 * Where an item's dnd5e (4.x+) recharge lives: { uses, activity }, the item's own uses first, else the first
 * activity whose uses recharge (activity is null for the item's own). null without one.
 */
function rechargeSource(item) {
  const recharges = uses => Array.isArray(uses?.recovery) && uses.recovery.some(r => r?.period === "recharge");
  if (recharges(item?.system?.uses)) return { uses: item.system.uses, activity: null };
  const activity = activitiesOf(item).find(a => recharges(a?.uses));
  return activity ? { uses: activity.uses, activity } : null;
}

/** dnd5e recharge of an item: { min, ready } or null. 4.x+: uses.recovery "recharge" (item or activity); 3.x: system.recharge. */
function rechargeInfo(item) {
  const source = rechargeSource(item);
  if (source) {
    const rec = source.uses.recovery.find(r => r?.period === "recharge");
    return { min: Number(rec.formula) || 6, ready: Number(source.uses.value) > 0 };
  }
  const old = item?.system?.recharge;
  if (old && Number(old.value) > 0) return { min: Number(old.value), ready: !!old.charged };
  return null;
}

function rechargeText(item) {
  const info = rechargeInfo(item);
  if (!info) return "";
  const range = info.min >= 6 ? "6" : `${info.min}–6`;
  return t(info.ready ? "Chat.RechargeReady" : "Chat.RechargeSpent", { range });
}

function refreshRecharge(option) {
  const item = fromUuidSync(option.dataset.itemUuid);
  const info = rechargeInfo(item);
  const label = option.querySelector("[data-label]");
  if (label && item) label.textContent = rechargeText(item);
  option.classList.toggle("dxrm-spent", !!info && !info.ready);
  const roll = option.querySelector("button.dxrm-recharge");
  if (roll) roll.disabled = !game.user.isGM || !info || info.ready;
}

/** Roll an item's recharge through the system (dnd5e 4.x+ uses, or the 3.x item method). */
async function rollRecharge(item) {
  if (!game.user.isGM || !item) return null;
  // Recharge only on an activity (dnd5e 5.x): that activity's uses roll it.
  const source = rechargeSource(item);
  if (source?.activity && typeof source.uses.rollRecharge === "function") return source.uses.rollRecharge();
  if (typeof item.rollRecharge === "function") return item.rollRecharge();
  if (typeof item.system?.uses?.rollRecharge === "function") return item.system.uses.rollRecharge();
  ui.notifications.warn(t("Notify.NoRecharge", { item: item.name }));
  return null;
}

function rechargeOptions(actor) {
  return [...(actor?.items ?? [])]
    // "Never remind" on the item (Reminder dialog, the card's exclude button) leaves it out here too.
    .filter(item => item.getFlag?.(MODULE_ID, "kind") !== "none" && rechargeInfo(item))
    .map(item => ({ item, kind: "recharge", cost: 1, entry: null }));
}

/** Auras of other creatures that the current creature starts its turn in (Stench). Needs measured distances. */
function auraOptions(actor) {
  const out = [];
  const ignorePlayers = setting("IgnorePlayerOwned");
  for (const other of otherActors(actor)) {
    if (ignorePlayers && other.hasPlayerOwner) continue;
    const d = distanceBetween(actor, other);
    if (d === null) continue;
    for (const option of findReminders(other).filter(r => r.kind === "aura")) {
      const range = Number(option.entry?.rangeFt) || 5;
      if (d <= range) out.push({ ...option, note: t("Chat.AuraFrom", { name: displayName(other) }) });
    }
  }
  return out;
}

/** One card per turn change: the end of the last creature's turn and the start of the next one's. */
function checkTurnTraits(combat, priorCombatant, currentCombatant, turnEnded) {
  const groups = [];
  const wantTurn = setting("TurnReminders");

  // The prior creature's turn ended (also a lone combatant whose round advanced). Its end window is
  // cleared even while turn reminders are off, so old damage doesn't show up once they are on again.
  if (priorCombatant && turnEnded && ownTurnEligible(priorCombatant)) {
    const actor = priorCombatant.actor;
    const options = wantTurn
      ? findReminders(actor)
        .filter(r => r.kind === "turn" && r.entry?.phase === "end" && hpConditionMet(actor, r.entry))
        .map(o => turnTraitOption(actor, o, "end"))
      : [];
    if (options.length) groups.push({ actor, text: t("Chat.TurnEndText", { name: escapeHTML(displayName(actor)) }), options });
    damageSince.get(actor.uuid)?.end.clear();
  }

  const actor = currentCombatant?.actor;
  if (actor && !currentCombatant.isDefeated) {
    const own = ownTurnEligible(currentCombatant);
    const options = [];
    if (own && wantTurn) {
      options.push(...findReminders(actor)
        .filter(r => r.kind === "turn" && r.entry?.phase !== "end" && hpConditionMet(actor, r.entry))
        .map(o => turnTraitOption(actor, o, "start")));
    }
    if (own && setting("RechargeReminders")) options.push(...rechargeOptions(actor));
    if (setting("AuraReminders")) options.push(...auraOptions(actor));
    if (options.length) groups.push({ actor, text: t("Chat.TurnStartText", { name: escapeHTML(displayName(actor)) }), options });
    damageSince.get(actor.uuid)?.start.clear();
  }

  if (groups.length) postTurnTraitsCard(combat, groups);
}

async function postTurnTraitsCard(combat, groups) {
  await deletePrevious(combat, "turn-traits");
  return postGroupsCard("turn-traits", "fa-hourglass-half", t("Chat.TurnTraitsTitle"), groups,
    { combatId: combat.id, round: combat.round });
}

/* -------------------------------------------- */
/*  HP changes: death, bloodied, damage, mythic  */
/* -------------------------------------------- */

/**
 * Path inside actor.system that holds the current HP number: the HpPath setting, otherwise the
 * system's primary token attribute (dnd5e: attributes.hp.value).
 */
function hpPathFor(actor) {
  const custom = String(setting("HpPath") ?? "").trim();
  if (custom) return custom.replace(/^system\./, "");
  const attr = game.system.primaryTokenAttribute || "attributes.hp";
  const val = getProp(actor?.system ?? {}, attr);
  if (val && typeof val === "object" && "value" in val) return `${attr}.value`;
  return attr;
}

function currentHp(actor) {
  const v = Number(getProp(actor?.system ?? {}, hpPathFor(actor)));
  return Number.isFinite(v) ? v : null;
}

/** Maximum HP next to the watched value (attributes.hp.value -> attributes.hp.max), or null. */
function maxHp(actor) {
  const path = hpPathFor(actor);
  if (!path.endsWith(".value")) return null;
  const v = Number(getProp(actor?.system ?? {}, path.replace(/\.value$/, ".max")));
  return Number.isFinite(v) && v > 0 ? v : null;
}

// Remember the HP before the update (on the client that makes it); it travels with the update options.
Hooks.on("preUpdateActor", (actor, changes, options) => {
  try {
    if (!foundry.utils.hasProperty(changes, `system.${hpPathFor(actor)}`)) return;
    options[PREV_HP_KEY] = currentHp(actor);
  } catch (err) {
    console.error(`${MODULE_ID} | preUpdateActor`, err);
  }
});

// Fires on every client: only the active GM posts.
Hooks.on("updateActor", (actor, changes, options) => {
  try {
    onHpChange(actor, changes, options);
  } catch (err) {
    console.error(`${MODULE_ID} | updateActor`, err);
  }
});

// Fallback for unlinked tokens, in case the actor hook doesn't fire for synthetic actors.
Hooks.on("updateToken", (tokenDoc, changes, options) => {
  try {
    if (tokenDoc.actorLink || !changes.delta?.system || !tokenDoc.actor) return;
    const system = { system: changes.delta.system };
    if (!foundry.utils.hasProperty(system, `system.${hpPathFor(tokenDoc.actor)}`)) return;
    onHpChange(tokenDoc.actor, system, options);
  } catch (err) {
    console.error(`${MODULE_ID} | updateToken`, err);
  }
});

function onHpChange(actor, changes, options) {
  if (!isResponsibleGM() || !actor) return;
  if (!foundry.utils.hasProperty(changes, `system.${hpPathFor(actor)}`)) return;
  const hp = currentHp(actor);
  if (hp === null) return;
  const prev = typeof options?.[PREV_HP_KEY] === "number" ? options[PREV_HP_KEY] : null;

  // updateActor and updateToken can both report the same change of an unlinked token.
  const stamp = `${prev}:${hp}`;
  const last = lastHpChange.get(actor.uuid);
  if (last?.stamp === stamp && Date.now() - last.at < 1000) return;
  lastHpChange.set(actor.uuid, { stamp, at: Date.now() });

  if (prev !== null && hp < prev) trackTurnDamage(actor, prev - hp);
  if (prev !== null && prev <= 0 && hp > 0) onRevived(actor);
  if (prev !== null) checkBloodied(actor, prev, hp);
  checkDeath(actor, hp, prev);
}

/* Death triggers ------------------------------- */

/** The creature's own death trigger for the moment it drops to 0 HP (not another creature's, not a death save's). */
const isDropTrigger = r => r.kind === "death" && !OTHERS_DEATH_TRIGGERS.includes(r.entry?.trigger) && r.entry?.trigger !== "death_save";

function checkDeath(actor, hp, prev) {
  const key = actor.uuid;
  if (hp > 0) {
    deathAlerted.delete(key);
    return;
  }
  // Already at 0 before this update: not a new drop.
  if (prev !== null && prev <= 0) return;
  if (deathAlerted.has(key)) return;

  const skipOwn = setting("IgnorePlayerOwned") && actor.hasPlayerOwner;
  const deathOn = setting("DeathReminders") && !deathModuleActive();
  const own = deathOn && !skipOwn ? findReminders(actor).filter(isDropTrigger) : [];
  const others = deathOn && setting("DeathOthers") ? deathOthers(actor) : [];
  const mythic = !skipOwn && setting("MythicReminders") ? mythicAtZero(actor) : null;
  if (!own.length && !others.length && !mythic) return;

  deathAlerted.add(key);
  postDeathCard(actor, own, others, mythic);
}

/** Effects on the dying creature that a caster put there (Hunter's Mark, Hex): is `other` that caster? */
function markedBy(effects, other, option) {
  const names = [option.item?.name, option.entry?.name].filter(Boolean).map(n => withoutParens(normalizeName(n)));
  return effects.some(effect => {
    const name = withoutParens(normalizeName(effect?.name));
    const sameName = !!name && names.some(n => n && (name === n || name.includes(n)));
    let origin = null;
    try {
      origin = effect?.origin ? fromUuidSync(effect.origin, { strict: false }) : null;
    } catch {
      origin = null;
    }
    const originActor = origin instanceof Actor ? origin : origin?.actor ?? origin?.item?.actor ?? null;
    if (originActor) return originActor.uuid === other.uuid && (sameName || origin === option.item || origin?.item === option.item);
    return sameName;
  });
}

/** Is `companion` a creature of the player who owns the character `owner` (a familiar, steed, steel defender)? */
function isCompanionOf(companion, owner) {
  if (owner?.type !== "character" || companion?.type === "character") return false;
  const owners = a => Object.entries(a?.ownership ?? {})
    .filter(([id, level]) => id !== "default" && level >= 3 && !game.users.get(id)?.isGM)
    .map(([id]) => id);
  const ownerIds = new Set(owners(owner));
  return owners(companion).some(id => ownerIds.has(id));
}

/**
 * Death triggers of other creatures: the killer (last attacker or the creature whose turn it is), the caster
 * whose mark is on the creature, the companion's owner, and creatures in range.
 * @returns {{actor: Actor, options: object[]}[]}
 */
function deathOthers(actor) {
  const killers = new Set();
  const attacker = lastAttacker.get(actor.uuid);
  if (attacker && Date.now() - attacker.at < 120000) killers.add(attacker.uuid);
  const current = combatOf(actor)?.combatant?.actor;
  if (current) killers.add(current.uuid);
  const effects = [...(actor.appliedEffects ?? actor.effects ?? [])];

  const groups = [];
  for (const other of otherActors(actor)) {
    const options = findReminders(other).filter(r => {
      if (r.kind !== "death") return false;
      const trigger = r.entry?.trigger;
      if (!OTHERS_DEATH_TRIGGERS.includes(trigger)) return false;
      if (trigger === "you_kill") return killers.has(other.uuid) && opposed(actor, other);
      if (trigger === "marked_target_dies") return markedBy(effects, other, r);
      if (trigger === "companion_dies") return isCompanionOf(actor, other);
      return opposed(actor, other) && withinRange(actor, other, r.entry?.rangeFt);
    });
    if (options.length) groups.push({ actor: other, options });
  }
  return groups;
}

/** A creature with mythic actions whose mythic trait hasn't triggered yet: its trait may trigger now. */
function mythicAtZero(actor) {
  if (!findReminders(actor).some(r => r.kind === "mythic")) return null;
  const combat = combatOf(actor);
  if (mythicActive(combat, actor)) return null;
  return { combat, traits: mythicTraitItems(actor).map(item => ({ item, kind: "mythic-trait", cost: 1, entry: null })) };
}

/** Back above 0 HP with mythic actions: that was its mythic trait, so its mythic actions are available now. */
function onRevived(actor) {
  if (!setting("MythicReminders") || !findReminders(actor).some(r => r.kind === "mythic")) return;
  const combat = combatOf(actor);
  if (!combat?.started || mythicActive(combat, actor)) return;
  markMythicActive(actor, combat).then(done => {
    if (done) ui.notifications.info(t("Notify.MythicActive", { name: displayName(actor) }));
  });
}

/**
 * Post the death trigger card for an actor (API: ignores HP and the other checks).
 * @param {Actor} actor
 * @param {object[]|Item[]} [options]  findReminders() results or items; default: the actor's own death triggers
 */
/**
 * Death Trigger Alerts' triggerStatus, with its return values: { trigger, reason: "always" | "never" | "list" |
 * "none", detail? } ("always" / "never": set on the item, this module's setting or the old one; detail: the
 * matched list entry's name).
 */
function triggerStatus(item) {
  const flag = item?.getFlag?.(MODULE_ID, "kind");
  const status = kindOf(item);
  if (status.kind === "death") {
    if (status.reason === "flag") return { trigger: true, reason: "always" };
    return { trigger: true, reason: "list", detail: status.entry?.name ?? "" };
  }
  const ownFlag = flag === "none" || KINDS.includes(flag);
  if (flag === "none" || (!ownFlag && oldDeathFlag(item) === false)) return { trigger: false, reason: "never" };
  return { trigger: false, reason: "none" };
}

async function deathAlert(actor, options) {
  if (!game.user.isGM || !actor) return null;
  options ??= findReminders(actor).filter(isDropTrigger);
  const list = options.map(o => (o instanceof Item ? { item: o, kind: "death", cost: 1, entry: kindOf(o).entry ?? null } : o));
  return postDeathCard(actor, list, [], null);
}

async function postDeathCard(actor, own, others = [], mythic = null) {
  if (!own?.length && !others.length && !mythic) return null;
  const name = escapeHTML(displayName(actor));
  const groups = [];
  if (own?.length || mythic) {
    const mythicHtml = mythic ? `
      <p class="dxrm-text">${t("Chat.MythicText", { name })}</p>
      <div class="dxrm-row">
        <button type="button" class="dxrm-mythic-on" data-actor-uuid="${escapeHTML(actor.uuid)}"
                data-combat-id="${escapeHTML(mythic.combat?.id ?? "")}">
          <i class="fa-solid fa-star"></i> <span>${t("Chat.MythicOn")}</span>
        </button>
      </div>` : "";
    groups.push({
      actor,
      text: own?.length ? t("Chat.DeathText", { name }) : "",
      options: [
        ...(own ?? []).map(o => ({ ...o, kind: "death" })),
        ...(mythic?.traits ?? []).filter(m => !(own ?? []).some(o => o.item === m.item))
      ],
      extra: mythicHtml
    });
  }
  for (const group of others) {
    groups.push({ actor: group.actor, text: t("Chat.DeathOthersText", { name }), options: group.options.map(o => ({ ...o, kind: "death" })) });
  }
  return postGroupsCard("death", "fa-skull", t(own?.length || others.length ? "Chat.DeathTitle" : "Chat.MythicTitle"), groups);
}

/* Bloodied ------------------------------------- */

function checkBloodied(actor, prev, hp) {
  if (!setting("BloodiedReminders") || hp <= 0) return;
  if (setting("IgnorePlayerOwned") && actor.hasPlayerOwner) return;
  const max = maxHp(actor);
  if (!max || !(prev > max / 2 && hp <= max / 2)) return;
  const options = findReminders(actor).filter(r => r.kind === "bloodied");
  if (!options.length) return;
  postGroupsCard("bloodied", "fa-droplet", t("Chat.BloodiedTitle"),
    [{ actor, text: t("Chat.BloodiedText", { name: escapeHTML(displayName(actor)), hp, max }), options }]);
}

/* Damage taken --------------------------------- */

/** Damage in one combat turn crossing an entry's threshold (Swallow: 30 damage from a creature inside). */
function trackTurnDamage(actor, amount) {
  if (!setting("DamageReminders") || (setting("IgnorePlayerOwned") && actor.hasPlayerOwner)) return;
  const combat = combatOf(actor);
  if (!combat?.started) return;
  const key = `${combat.id}:${combat.round}:${combat.turn}`;
  const rec = turnDamage.get(actor.uuid);
  const before = rec?.key === key ? rec.total : 0;
  const total = before + amount;
  turnDamage.set(actor.uuid, { key, total });

  const options = findReminders(actor).filter(r => {
    const limit = Number(r.entry?.threshold);
    return r.kind === "damage" && limit > 0 && before < limit && total >= limit;
  });
  if (!options.length) return;
  postGroupsCard("damage", "fa-heart-crack", t("Chat.DamageTitle"),
    [{ actor, text: t("Chat.DamageThresholdText", { name: escapeHTML(displayName(actor)), total }), options }]);
}

// dnd5e works out the damage (with its types) right before applying it; remember the types for applyDamage.
// The damage preview in chat cards also calculates, so nothing is posted here.
Hooks.on("dnd5e.calculateDamage", (actor, damages, options) => {
  try {
    if (!game.user.isGM || !actor?.uuid || !Array.isArray(damages) || !options || typeof options !== "object") return;
    // Only types that do damage after resistances and immunities (an immune type is calculated as 0).
    const types = [...new Set(damages.filter(d => Number(d?.value) > 0).map(d => d?.type)
      .filter(type => typeof type === "string" && type !== "healing" && type !== "temphp"))];
    // One queue per options object and actor: a macro that reuses one options object for several
    // applications to the same actor gets each calculation's types back in order.
    const byActor = lastDamageTypes.get(options) ?? new Map();
    const queue = byActor.get(actor.uuid) ?? [];
    queue.push(types);
    // Previews recalculate with the same options on every render: keep only the latest few.
    if (queue.length > DAMAGE_QUEUE_MAX) queue.splice(0, queue.length - DAMAGE_QUEUE_MAX);
    byActor.set(actor.uuid, queue);
    lastDamageTypes.set(options, byActor);
  } catch (err) {
    console.error(`${MODULE_ID} | calculateDamage`, err);
  }
});

// Fires only on the client that applied the damage (usually the GM).
Hooks.on("dnd5e.applyDamage", (actor, amount, options) => {
  try {
    onDamageApplied(actor, amount, options);
  } catch (err) {
    console.error(`${MODULE_ID} | applyDamage`, err);
  }
});

/** Note damage types an actor took in its windows since the start / end of its last turn (for Regeneration). */
function recordDamageTypes(actor, types) {
  const since = damageSince.get(actor.uuid) ?? { start: new Set(), end: new Set() };
  for (const type of types) {
    since.start.add(type);
    since.end.add(type);
  }
  damageSince.set(actor.uuid, since);
}

function onDamageApplied(actor, amount, damageOptions) {
  if (!game.user.isGM || !actor?.uuid || !damageOptions || typeof damageOptions !== "object") return;
  // The types of this application's own calculation (same options object, oldest first), used once.
  const byActor = lastDamageTypes.get(damageOptions);
  const queue = byActor?.get(actor.uuid);
  const types = queue?.shift();
  if (queue && !queue.length) byActor.delete(actor.uuid);
  if (!types?.length || Number(amount) < 0) return;

  recordDamageTypes(actor, types);
  // The turn traits are checked by the responsible GM: send it applied damage from another GM's client.
  if (!isResponsibleGM()) emitSocket({ type: "damage", actorUuid: actor.uuid, types });

  if (!setting("DamageReminders") || (setting("IgnorePlayerOwned") && actor.hasPlayerOwner)) return;
  const options = findReminders(actor).filter(r => r.kind === "damage"
    && Array.isArray(r.entry?.damageTypes) && r.entry.damageTypes.some(type => types.includes(type)));
  if (!options.length) return;
  postGroupsCard("damage", "fa-heart-crack", t("Chat.DamageTitle"), [{
    actor,
    text: t("Chat.DamageTypesText", { name: escapeHTML(displayName(actor)), types: escapeHTML(types.map(damageLabel).join(", ")) }),
    options
  }]);
}

/* -------------------------------------------- */
/*  Saving throws: before the roll              */
/* -------------------------------------------- */

/** Traits that change a saving throw (Magic Resistance, Evasion): whisper them while the roll dialog is open. */
function onSaveStart(actor, ability, config) {
  if (!game.user.isGM || !setting("SaveReminders") || !(actor instanceof Actor)) return;
  if (config?.isConcentration) return;
  // dnd5e rolls a death save as a saving throw too: those get the death save card (onDeathSaveStart).
  if (Array.isArray(config?.hookNames) && config.hookNames.includes("deathSave")) return;
  if (setting("IgnorePlayerOwned") && actor.hasPlayerOwner) return;
  const key = `${actor.uuid}:${ability}`;
  if (Date.now() - (lastSaveCard.get(key) ?? 0) < 1500) return;
  const options = findReminders(actor).filter(r => {
    const abilities = r.entry?.abilities;
    return r.kind === "save" && (!Array.isArray(abilities) || !abilities.length || abilities.includes(ability));
  });
  if (!options.length) return;
  lastSaveCard.set(key, Date.now());
  postGroupsCard("save", "fa-shield", t("Chat.SaveTitle"),
    [{ actor, text: t("Chat.SaveText", { name: escapeHTML(displayName(actor)), ability: escapeHTML(abilityLabel(ability)) }), options }]);
}

// dnd5e 4.x / 5.x (config.subject, config.ability) and 3.x (actor, config, ability). Never return false here.
for (const hook of ["dnd5e.preRollSavingThrowV2", "dnd5e.preRollSavingThrow"]) {
  Hooks.on(hook, config => {
    try {
      onSaveStart(config?.subject, config?.ability, config);
    } catch (err) {
      console.error(`${MODULE_ID} | ${hook}`, err);
    }
  });
}
Hooks.on("dnd5e.preRollAbilitySave", (actor, config, ability) => {
  try {
    onSaveStart(actor, ability, config);
  } catch (err) {
    console.error(`${MODULE_ID} | preRollAbilitySave`, err);
  }
});

/* -------------------------------------------- */
/*  Death saving throws                         */
/* -------------------------------------------- */

/** Whose death save a "death_save" entry is for: `whose` "self" (default), "allies" or "both". */
function deathSaveFor(entry, who) {
  const whose = ["self", "allies", "both"].includes(entry?.whose) ? entry.whose : "self";
  return who === "self" ? whose !== "allies" : whose !== "self";
}

/**
 * A death saving throw is about to be rolled (on the roller's client, often a player's). The responsible GM
 * posts the card; another client sends the event to it over the module socket.
 */
function onDeathSaveStart(actor) {
  if (!(actor instanceof Actor) || !setting("DeathReminders") || deathModuleActive()) return;
  // dnd5e calls more than one pre-roll hook for the same roll.
  const key = `${actor.uuid}:death-save`;
  if (Date.now() - (lastSaveCard.get(key) ?? 0) < 1500) return;
  lastSaveCard.set(key, Date.now());
  if (isResponsibleGM()) postDeathSaveCard(actor);
  else emitSocket({ type: "deathSave", actorUuid: actor.uuid });
}

/** The dying creature's own death save triggers and those of allies in range (Searing Vengeance, Circle of Mortality). */
function postDeathSaveCard(actor) {
  if (!isResponsibleGM() || !setting("DeathReminders") || deathModuleActive()) return null;
  const name = escapeHTML(displayName(actor));
  const isDeathSave = r => r.kind === "death" && r.entry?.trigger === "death_save";
  const groups = [];
  if (!(setting("IgnorePlayerOwned") && actor.hasPlayerOwner)) {
    const own = findReminders(actor).filter(r => isDeathSave(r) && deathSaveFor(r.entry, "self"));
    if (own.length) groups.push({ actor, text: t("Chat.DeathSaveText", { name }), options: own });
  }
  if (setting("DeathOthers")) {
    for (const other of otherActors(actor)) {
      if (!allied(actor, other)) continue;
      const options = findReminders(other).filter(r => isDeathSave(r) && deathSaveFor(r.entry, "allies")
        && withinRange(actor, other, r.entry?.rangeFt));
      if (options.length) groups.push({ actor: other, text: t("Chat.DeathSaveOthersText", { name }), options });
    }
  }
  crumb("deathSave.check", { groups: groups.length });
  return postGroupsCard("death-save", "fa-heart-pulse", t("Chat.DeathSaveTitle"), groups);
}

// dnd5e 4.1+ / 5.x: preRollDeathSaveV2 (config, dialog, message) with config.subject; 5.x also calls
// preRollDeathSave with the same arguments, 4.0 calls it as (actor, rollData). Never return false here.
for (const hook of ["dnd5e.preRollDeathSaveV2", "dnd5e.preRollDeathSave"]) {
  Hooks.on(hook, (first) => {
    try {
      onDeathSaveStart(first instanceof Actor ? first : first?.subject);
    } catch (err) {
      noteError("deathSave", err);
      console.error(`${MODULE_ID} | ${hook}`, err);
    }
  });
}

/* -------------------------------------------- */
/*  Module socket                               */
/* -------------------------------------------- */

const SOCKET = `module.${MODULE_ID}`;
/** Socket messages this client sent, handled and ignored (for the debug recorder). */
const socketStats = { sent: 0, received: 0, ignored: 0 };
const SOCKET_TYPES = ["damage", "deathSave"];
const SOCKET_RESULTS = ["recorded", "posted", "notResponsible", "badSender", "badPayload", "notAllowed", "tooSoon", "unknownType"];

function emitSocket(data) {
  try {
    if (!game.users.activeGM) return; // nobody to handle it
    game.socket.emit(SOCKET, data);
    socketStats.sent++;
    crumb("socket.send", { type: fixedValue(data?.type, SOCKET_TYPES) });
  } catch (err) {
    noteError("socketSend", err);
    console.error(`${MODULE_ID} | socket send`, err);
  }
}

/**
 * Socket messages come from any client, so nothing in them is trusted: the Foundry server appends the sender's
 * user id after the emitted payload (a message with more arguments is ignored), the actor must resolve, and
 * the message only records damage types or posts this module's own card, on the responsible GM only.
 */
function onSocket(data, senderId, ...extra) {
  let result;
  try {
    result = handleSocket(data, senderId, extra);
  } catch (err) {
    noteError("socket", err);
    console.error(`${MODULE_ID} | socket`, err);
    result = "badPayload";
  }
  if (result === "recorded" || result === "posted") socketStats.received++;
  else socketStats.ignored++;
  crumb("socket.receive", { type: fixedValue(data?.type, SOCKET_TYPES), result: fixedValue(result, SOCKET_RESULTS) });
}

function handleSocket(data, senderId, extra) {
  if (!isResponsibleGM()) return "notResponsible";
  if (extra.length || typeof senderId !== "string") return "badSender";
  const sender = game.users.get(senderId);
  if (!sender) return "badSender";
  if (!data || typeof data !== "object" || !SOCKET_TYPES.includes(data.type)) return "unknownType";
  const uuid = data.actorUuid;
  if (typeof uuid !== "string" || !uuid || uuid.length > 300) return "badPayload";
  let actor = null;
  try {
    actor = fromUuidSync(uuid, { strict: false });
  } catch {
    actor = null;
  }
  if (!(actor instanceof Actor)) return "badPayload";

  if (data.type === "damage") {
    // Only GM clients record damage types (calculateDamage / applyDamage check game.user.isGM).
    if (!sender.isGM) return "notAllowed";
    const known = globalThis.CONFIG?.DND5E?.damageTypes ?? {};
    const types = data.types;
    if (!Array.isArray(types) || !types.length || types.length > 20) return "badPayload";
    if (!types.every(type => typeof type === "string" && Object.hasOwn(known, type))) return "badPayload";
    recordDamageTypes(actor, [...new Set(types)]);
    return "recorded";
  }

  // deathSave: from a GM or an owner of the creature, which must be able to make death saves and be at 0 HP.
  if (!sender.isGM && !actor.testUserPermission?.(sender, "OWNER")) return "notAllowed";
  const death = getProp(actor.system ?? {}, "attributes.death");
  if (!death || typeof death !== "object" || (currentHp(actor) ?? 1) > 0) return "badPayload";
  const key = `${actor.uuid}:death-save`;
  if (Date.now() - (lastSaveCard.get(key) ?? 0) < 1500) return "tooSoon";
  lastSaveCard.set(key, Date.now());
  postDeathSaveCard(actor);
  return "posted";
}

/* -------------------------------------------- */
/*  Spells cast nearby (Counterspell)           */
/* -------------------------------------------- */

/** A dnd5e spell usage message: { caster, item } or null. 4.x+: messageType "usage"; 3.x: flags.dnd5e.use. */
function spellCast(message) {
  const f = message?.flags?.dnd5e;
  if (!f || !(f.messageType === "usage" || f.use)) return null;
  if ((f.item?.type ?? f.use?.type) !== "spell") return null;
  const uuid = f.item?.uuid ?? f.use?.itemUuid;
  let item = null;
  try {
    item = message.getAssociatedItem?.() ?? (uuid ? fromUuidSync(uuid, { strict: false }) : null);
  } catch {
    item = null;
  }
  const caster = item?.actor ?? ChatMessage.implementation.getSpeakerActor?.(message.speaker) ?? null;
  return caster ? { caster, item } : null;
}

// Fires on every client: only the active GM posts.
Hooks.on("createChatMessage", message => {
  try {
    onSpellMessage(message);
  } catch (err) {
    console.error(`${MODULE_ID} | spell message`, err);
  }
});

function onSpellMessage(message) {
  if (!isResponsibleGM() || !setting("SpellReminders")) return;
  const cast = spellCast(message);
  if (!cast) return;
  const { caster, item } = cast;
  const ignorePlayers = setting("IgnorePlayerOwned");
  const groups = [];
  for (const other of otherActors(caster)) {
    if ((ignorePlayers && other.hasPlayerOwner) || !opposed(other, caster)) continue;
    const options = findReminders(other).filter(r => r.kind === "spell" && r.item !== item && withinRange(other, caster, r.entry?.rangeFt));
    if (!options.length) continue;
    groups.push({
      actor: other,
      text: t("Chat.SpellText", { name: escapeHTML(displayName(other)), caster: escapeHTML(displayName(caster)), spell: escapeHTML(item?.name ?? "") }),
      options
    });
  }
  if (groups.length) postGroupsCard("spell", "fa-wand-sparkles", t("Chat.SpellTitle"), groups);
}

/* -------------------------------------------- */
/*  Chat cards: sound, buttons, live labels     */
/* -------------------------------------------- */

Hooks.on("createChatMessage", message => {
  const card = game.user.isGM ? message.getFlag(MODULE_ID, "card") : null;
  if (!card) return;
  const src = setting(card === "death" || card === "death-save" ? "DeathSound" : "Sound");
  if (!src) return;
  foundry.audio.AudioHelper.play({ src, volume: setting("Volume"), autoplay: true, loop: false }, false);
});

/** Fill in the live "cost / remaining" labels and disable what can't be afforded or was used. */
function refreshLabels(message, html) {
  const combat = game.combats?.get(message.getFlag(MODULE_ID, "combatId")) ?? null;
  for (const group of html.querySelectorAll(".dxrm-group[data-actor-uuid]")) {
    const actor = fromUuidSync(group.dataset.actorUuid);
    if (!actor) continue;
    const points = legendaryPoints(actor);
    const pointsEl = group.querySelector("[data-points]");
    if (pointsEl && points) pointsEl.textContent = pointsLabel(points);
    const resEl = group.querySelector("[data-resistance]");
    if (resEl) resEl.textContent = resistanceLabel(actor);

    for (const option of group.querySelectorAll(".dxrm-option")) {
      const kind = option.dataset.kind;
      if (kind === "recharge") {
        refreshRecharge(option);
        continue;
      }
      if (!POINT_KINDS.includes(kind)) continue;
      const cost = Number(option.dataset.cost) || 1;
      const item = fromUuidSync(option.dataset.itemUuid);
      const used = kind === "villain" && villainUsed(combat, item);
      const short = points ? cost > points.value : false;
      const label = option.querySelector("[data-label]");
      if (label) {
        const left = points ? t("Chat.Left", { value: points.value }) : "";
        const base = t("Chat.Cost", { cost }) + (left ? ` · ${left}` : "");
        label.textContent = used ? t("Chat.Used") : kind === "villain" ? `${base} · ${t("Chat.OncePerCombat")}` : base;
      }
      option.classList.toggle("dxrm-short", short);
      option.classList.toggle("dxrm-spent", used);
      const use = option.querySelector("button.dxrm-use");
      if (use) use.disabled = !game.user.isGM || short || used;
    }
  }
  for (const btn of html.querySelectorAll("button.dxrm-mythic-on")) {
    const actor = fromUuidSync(btn.dataset.actorUuid);
    const combat = mythicButtonCombat(btn, actor);
    btn.disabled = !game.user.isGM || !combat || mythicActive(combat, actor);
  }
  for (const btn of html.querySelectorAll("button.dxrm-resist-use")) {
    const actor = fromUuidSync(btn.dataset.actorUuid);
    const res = legendaryResistance(actor);
    const label = btn.querySelector("[data-resistance]");
    if (label && res) label.textContent = t("Chat.Resistance", { value: res.value, max: res.max });
    btn.disabled = !game.user.isGM || !res || res.value <= 0;
  }
}

Hooks.on("renderChatMessageHTML", (message, html) => {
  const card = message.getFlag(MODULE_ID, "card");
  if (!card) return;
  const cardType = fixedValue(card, CARDS);
  refreshLabels(message, html);

  html.querySelectorAll("button.dxrm-use, button.dxrm-open, button.dxrm-exclude").forEach(btn => {
    if (!game.user.isGM) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const item = await fromUuid(btn.dataset.itemUuid);
      if (!item) {
        crumb("card.use", { card: cardType, result: "itemMissing" });
        ui.notifications.warn(t("Notify.ItemMissing"));
        return;
      }
      if (btn.classList.contains("dxrm-open")) {
        item.sheet?.render(true);
        return;
      }
      if (btn.classList.contains("dxrm-exclude")) {
        if (await excludeFromCard(item)) btn.closest(".dxrm-option")?.classList.add("dxrm-excluded");
        return;
      }
      btn.disabled = true;
      try {
        const kind = btn.closest(".dxrm-option")?.dataset.kind;
        const result = await useItem(item);
        crumb("card.use", {
          card: cardType, kind: fixedValue(kind, KINDS),
          result: result === null || result === undefined || result === false ? "cancelled" : "used"
        });
        // Outside dnd5e the postUseActivity hook doesn't fire, so record villain use here.
        if (kind === "villain" && result !== null && !game.system.id.startsWith("dnd5e")) {
          const combat = game.combats?.get(message.getFlag(MODULE_ID, "combatId")) ?? game.combat;
          await markVillainUsed(item, combat);
        }
      } finally {
        rerenderFor(message);
      }
    });
  });

  html.querySelectorAll("button.dxrm-recharge").forEach(btn => {
    if (!game.user.isGM) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const item = await fromUuid(btn.dataset.itemUuid);
      if (!item) {
        ui.notifications.warn(t("Notify.ItemMissing"));
        return;
      }
      btn.disabled = true;
      try {
        await rollRecharge(item);
      } finally {
        rerenderFor(message);
      }
    });
  });

  html.querySelectorAll("button.dxrm-mythic-on").forEach(btn => {
    if (!game.user.isGM) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const actor = await fromUuid(btn.dataset.actorUuid);
      const combat = mythicButtonCombat(btn, actor);
      if (!actor || !combat) {
        ui.notifications.warn(t("Notify.NoCombat"));
        return;
      }
      btn.disabled = true;
      if (await markMythicActive(actor, combat)) ui.notifications.info(t("Notify.MythicActive", { name: displayName(actor) }));
    });
  });

  html.querySelectorAll("button.dxrm-resist-use").forEach(btn => {
    if (!game.user.isGM) {
      btn.disabled = true;
      return;
    }
    btn.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      const actor = await fromUuid(btn.dataset.actorUuid);
      if (!actor) {
        ui.notifications.warn(t("Notify.ItemMissing"));
        return;
      }
      btn.disabled = true;
      try {
        await useResistance(actor);
      } finally {
        rerenderFor(message);
      }
    });
  });
});

/**
 * The combat a death card's "Mythic trait used" button belongs to (the one the creature dropped in), while it
 * still runs with the creature in it; otherwise null, so a card from an earlier combat can't switch on mythic
 * actions in a later one.
 */
function mythicButtonCombat(btn, actor) {
  const combat = btn?.dataset?.combatId ? game.combats?.get(btn.dataset.combatId) ?? null : null;
  if (!combat?.started || !actor?.uuid) return null;
  return combat.combatants.some(cb => cb.actor?.uuid === actor.uuid) ? combat : null;
}

/** Re-render a card so its labels show the current points. */
function rerenderFor(message) {
  try {
    ui.chat?.updateMessage?.(message);
  } catch (err) {
    console.debug(`${MODULE_ID} | rerender`, err);
  }
}

/** When legendary points, resistances or villain use change, refresh the cards that show them. */
function refreshCardsFor(actorUuid) {
  for (const message of game.messages.contents.slice(-50)) {
    const uuids = message.getFlag(MODULE_ID, "actorUuids");
    if (Array.isArray(uuids) && (!actorUuid || uuids.includes(actorUuid))) rerenderFor(message);
  }
}

Hooks.on("updateActor", (actor, changes) => {
  if (!game.user.isGM) return;
  if (foundry.utils.hasProperty(changes, "system.resources")) refreshCardsFor(actor.uuid);
});

Hooks.on("updateToken", (tokenDoc, changes) => {
  if (!game.user.isGM || !changes.delta?.system?.resources || !tokenDoc.actor) return;
  refreshCardsFor(tokenDoc.actor.uuid);
});

// Recharge rolls and uses change items, not the actor.
Hooks.on("updateItem", item => {
  if (!game.user.isGM || !item?.actor) return;
  if (rechargeInfo(item)) refreshCardsFor(item.actor.uuid);
});

Hooks.on("updateCombat", (combat, changes) => {
  if (!game.user.isGM) return;
  if (foundry.utils.hasProperty(changes, `flags.${MODULE_ID}`)) refreshCardsFor(null);
});

/** Use an item in whatever way the current system supports (dnd5e: the native pipeline). */
async function useItem(item) {
  if (typeof item.use === "function") return item.use();
  crumb("item.useFallback", { via: ["roll", "toChat", "toMessage", "displayCard"].find(m => typeof item[m] === "function") ?? "description" });
  if (typeof item.roll === "function") return item.roll();
  if (typeof item.toChat === "function") return item.toChat();
  if (typeof item.toMessage === "function") return item.toMessage();
  if (typeof item.displayCard === "function") return item.displayCard();

  const TextEditorImpl = foundry.applications.ux.TextEditor.implementation;
  const raw = typeof item.system?.description === "string"
    ? item.system.description
    : item.system?.description?.value ?? "";
  const enriched = await TextEditorImpl.enrichHTML(raw, { relativeTo: item, rollData: item.getRollData?.() });
  await ChatMessage.implementation.create({
    speaker: ChatMessage.implementation.getSpeaker({ actor: item.actor }),
    content: `<h3>${escapeHTML(item.name)}</h3>${enriched}`
  });
  ui.notifications.info(t("Notify.Posted", { item: item.name }));
  return true;
}
