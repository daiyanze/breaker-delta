# 0035 The attention gate

Date: 2026-12-16. Status: proposed (agent); the owner accepts it by merging.
Part of the v2 wave algorithm (#679). Touches no invariant: the model gives
a content type and five axes, code weighs them and decides (invariant 1).

## Goal

A topic becomes a wave when enough independent participants report it
(invariant 3). That counts agreement, not importance: three outlets
reprinting a patch release or a listicle make a wave as easily as a major
model release. The product review of 2026-12-14 found waves of this kind on
the front page. v2 adds a second condition: the topic must deserve the
attention of the site's readers.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| v2 = participants >= 3 AND attention score A >= 55 AND in scope | owner, 2026-12-15 ("可以", spec doc of #679) |
| The model gives 5 axes and a content type; code weighs them with AIHOT's table | owner, 2026-12-15 (same) |
| A second vote within 12 points of the threshold, mean of the votes | owner, 2026-12-15 (same, from AIHOT) |
| Score when a topic first reaches the threshold, again when its participants double | agent's proposal |
| A formed wave is never gated again | agent's proposal |
| The attend call runs on the assign chain, recorded as task `assign` | agent's proposal |
| No score, no wave (no model: topics wait); `attentionThreshold` 0 turns the gate off | agent's proposal |
| `attentionPerRun` 20, `attentionEchoes` 12 | agent's proposal |
| Everything else below | agent's proposal |

## Decision

1. **A new step, `attend`, between assign and compute.** It picks the live
   topics that never formed whose forming participants (`formingEchoes`,
   counted by `participantOf`) reach `waveThreshold`, and that were never
   scored or have doubled their participants since their last round
   (`needsAttention`). Most participants first; at most `attentionPerRun`
   calls a run, the rest wait.
2. **The scorer sees the story, not who told it.** Its input is the
   topic's earliest `attentionEchoes` echoes: id, title and excerpt. No
   source, group, URL or count, so a famous outlet earns nothing. The
   prompt, `attend-v1`, adapts AIHOT's event attention scorer
   (github.com/KKKKhazix/AIHOT, MIT, commit 3e1abc0): seven content types,
   five axes from 0 to 10 (significance, novelty, credibility, resonance,
   actionability). The answer schema (`AttentionResultSchema`) has no total.
3. **Code computes the score.** `attentionScore` sums axis times weight
   for the content type (`attentionWeights`, each row summing to 10), so
   the score is 0 to 100. A first score within `attentionBand` of
   `attentionThreshold` gets a second vote; the round's score is the floor
   of their mean (`roundScore`). Every vote is a row in `topic_attention`
   (migration 0022).
4. **Compute gates forming only.** `nextTopicStatus` lets a topic form
   when, besides the participant threshold, its latest round at or before
   the slot (`latestAttention`) passes (`passesAttention`). A topic already
   formed keeps its state by the old rules: the gate decides whether a
   story starts on the board, not whether it stays. A desk-forced topic is
   not scored.
5. **No score, no wave.** With no attend model (no assign chain, or a
   failed call) a topic at the threshold waits for its score. This keeps
   the board honest when a model is down, as the assign step already does
   for unassigned echoes. `attentionThreshold: 0` turns the gate and its
   calls off.
6. **Measured.** The eval gains the `attend` task on the assign chain, with
   synthetic cases holding `expect: pass | hold` and an `agreement`
   metric. The threshold and weights are tuned on labelled real topics in
   the E6 replay (#678).

## Consequences

- Each new candidate topic costs one or two extra calls on the assign
  chain; at most `attentionPerRun` a run.
- A wave forms one run later than before only when the attend call fails;
  otherwise in the same run, since attend runs before compute.
- `topic_attention` is exported with the public data (scores and model
  names only, no text), so a rebuild from an export recomputes the same
  board.
- The desk does not show the score yet; a follow-up adds it to the topic
  view (#675).
