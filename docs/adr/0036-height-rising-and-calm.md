# 0036 Wave height per participant, rising by new participants, calm after 4 days

Date: 2026-12-17. Status: proposed (agent); the owner accepts it by merging.
Part of the v2 wave algorithm (#679), steps 5 and 6. Touches no invariant:
code computes height, rank and rising from echoes (invariant 1).

## Goal

The product review of 2026-12-14 found three faults in how a wave moves on
the board: one outlet posting many times, or one busy group, lifts a wave;
one heat spike marks a wave as rising; and heat-only groups keep a story
up for a week after the news stopped.

## Who decided what

Marked per lesson L16.

| Value | Decided by |
| --- | --- |
| Each participant counts its best echo; group-normalised heat (p90); role weights 1 / 0.6 / 0.3 | owner, 2026-12-15 (v2 spec, "可以") |
| Rank by height only; the attention score is a gate, not a ranking input | owner, 2026-12-15 (same) |
| Rising = 2 new participants in 6 hours; `risingPercent24h` kept unused for one release | owner, 2026-12-15 (same) |
| Calm after 4 days; signal groups are not activity | owner, 2026-12-15 (same) |
| A participant is new only after the wave formed, so forming is not a rise | agent's proposal |
| The source bonus counts participants, signal groups left out | agent's proposal |
| Momentum stored per point (`wave_points.new_participants`, migration 0023) | agent's proposal |
| `heightPerParticipant` as a setting, `false` giving the v1 formula | agent's proposal |
| The mail keeps `risingPercent24h` for its wording | agent's proposal |

## Decision

1. **Height** (`waveHeight` with `perParticipant`): per participant
   (`participantOf`, #658), only its best echo counts, each echo's score
   `r * (1 + log10(1 + h / h90)) * 0.5^(age / halfLife)` with `r` its
   group role's weight (`roleWeights`) and `h90` the group's p90 heat over
   the window (`heatNormalisation: group`); times `1 + sourceBonus * (P - 1)`,
   `P` the participants that are not signal groups.
2. **Momentum** (`newParticipants`): the participants whose first forming
   echo (in scope, not signal, not stale) was first seen within
   `momentumHours` and after the wave formed. Compute stores it on each up
   point.
3. **Rising**: the changes step writes `wave_rising` when a point's
   momentum reaches `risingNewParticipants` and the topic's previous point's
   did not (`crossedRising`). Heat growth as a second rule (O2) waits for
   the E6 replay (#678).
4. **Calm**: `calmAfterDays` 4; signal-group and stale echoes were already
   left out of activity (#655).

## Consequences

- Heights fall for topics carried by one prolific outlet or one busy
  group; ranks change. The E6 replay (#678) shows the owner the rank
  changes before release.
- Stored settings history parses missing keys with the new defaults, so a
  rebuild of a slot before this change recomputes it with v2 and reports
  differences; that is expected.
- Waves leave the board three days sooner.
