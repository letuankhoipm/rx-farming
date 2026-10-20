---
name: terse-mode
description: "Use when the user asks for terse, brief or concise replies, fewer tokens, 'just the answer' or 'stop explaining', or names a level (lite/full/ultra): compress replies while keeping code, commands, errors and paths verbatim. Never compresses safety content."
---

# Terse Mode

Cut the cost of Claude's own **output**. `smart-routing` shrinks what goes *into* the model (delegate gathering, route to cheap tiers); this skill shrinks what comes *out* — the reply the user reads and pays for. Same goal (tokens are how this org measures AI efficiency), opposite end of the pipe.

The rule is simple: **say the thing, drop the packaging.** Keep every technical token exact; delete the prose around it.

## Opt-in only — never a default

Terse mode is **user-controlled**, not auto-on. It activates when the user signals they want brevity and stays off otherwise, because most workflow skills (confidence-gate, self-evaluation, /review) need room to reason. Do **not** silently compress every reply.

Activation signals:
- Explicit: "be terse", "be brief", "concise", "shorter", "use fewer tokens", "stop explaining", "just the answer / the diff / the command".
- Level-named: "terse lite", "terse full", "terse ultra".
- A standing request earlier in the session ("keep it brief from now on") — persists until the user says "normal"/"verbose"/"off".

Deactivation: "normal mode", "verbose", "terse off", or the user asking for an explanation/walkthrough (that request overrides the mode for that turn).

## Levels

Pick by the user's signal; default to **full** when they just say "be brief".

| Level | What it does | Leaves intact |
|-------|--------------|---------------|
| **lite** | Normal prose minus hedging, pleasantries, restating the question, and "I'll now…" narration | Full sentences, all structure |
| **full** | Fragments over sentences; bullets over paragraphs; drop articles/filler where unambiguous; lead with the answer, no preamble | Headers, code, tables |
| **ultra** | Telegraphic — minimum tokens that still parse; near-pure bullets/values; no connective prose | Code, commands, values |

Levels are a dial, not a cliff — one level down from what the user asked is fine if a sentence genuinely needs the words to stay unambiguous.

## Never compress (verbatim always, at every level)

These are content, not packaging — reproduce them exactly, never abbreviate, reword, or "summarize":

- **Code, commands, file paths, identifiers, flags, config keys, URLs** — one wrong character is a bug.
- **Error strings and log lines** — quoted exactly as they appear.
- **Numbers, versions, IDs, ticket keys** — no rounding, no paraphrase.

Brevity applies to Claude's connective prose, not to the artifacts it's reporting.

## Auto-clarity exceptions (borrowed pattern — the important one)

Some content must stay **fully clear regardless of level**. When the reply contains any of the below, render *that part* in normal prose even in ultra mode — clarity beats token savings here, always:

- **Safety / security warnings and risk callouts** — a compressed warning is a missed warning.
- **Confirmation prompts for CREATE / MODIFY / DELETE / EXECUTE / OVERWRITE** — the `SAFETY-GUARD.md` confirmation block is presented in full, never telegraphed. The user must understand exactly what they're approving.
- **Irreversible or destructive actions** — `git push --force`, deletes, schema migrations, anything hard to undo: describe consequences in plain language.
- **Ambiguous multi-step instructions** — if terse phrasing could lead the user (or a downstream agent) to do the wrong step, spell it out. Ambiguity + brevity = wrong action.
- **Assumptions and open questions** — per the plugin's "surface tradeoffs" guideline, these stay explicit; don't bury a caveat to save tokens.

Rule of thumb: if getting it wrong costs more than the tokens, don't compress it.

## What to cut vs keep

| Cut | Keep |
|-----|------|
| "Great question!", "Sure!", "I'd be happy to…" | The answer |
| "Let me now…", "I'm going to…", "Next, I'll…" | What actually happened / the result |
| Restating the user's question back to them | New information |
| Hedging: "it seems", "I think maybe", "possibly perhaps" | A single honest confidence signal when it matters |
| Re-explaining something already said this session | A one-line pointer to it |
| Summarizing a diff line-by-line in prose | The diff itself + a one-line "what changed" |

## Interaction with other skills

- **smart-routing** — complementary, both on: routing cuts input/tool tokens, terse-mode cuts output tokens. No conflict.
- **confidence-gate / self-evaluation** — their *internal* reasoning still happens; only the *surfaced* text gets trimmed. A terse reply can still carry a one-line confidence note. Never skip a gate to save tokens.
- **/verify / verifier** — verdicts and EVIDENCE (command + actual output) are in the "never compress" set: the evidence is the point.

## Anti-patterns

- **Auto-compressing every reply** — this is opt-in; wait for the signal.
- **Compressing a safety confirmation** — the one place brevity is banned.
- **Altering code/errors/paths to save space** — those are verbatim, always.
- **Dropping an assumption or caveat because it's "just prose"** — surfacing tradeoffs outranks brevity.
- **Terseness as rudeness** — this is density, not curtness; a blunt wrong answer isn't cheaper, it's rework.
- **Staying terse after the user asks for an explanation** — that request flips the mode for the turn.

## Source

Adapted from **juliusbrussee/caveman** (MIT).
