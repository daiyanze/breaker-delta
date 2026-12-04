/** @jsxImportSource preact */
/**
 * "Who is inside" on a source group's page (#136, boards 22 and 23): the
 * names of the feeds, accounts or outlets the group reads, which all count
 * as one source (invariant 3). The names are as the read model gives them
 * (`SourceDetail.memberNames`); each is its source's own name, so it is not
 * translated. Two columns where there is room, one on phones. Styles:
 * `SourceMembers.css`.
 */
import type { VNode } from "preact";
import { Band } from "../Band/Band.tsx";

export interface SourceMembersProps {
  /** Unique on the page: the band's id. */
  id: string;
  /** The section's name in the rail. */
  name: string;
  /** One sentence under the name ("17 names, read as one source."). */
  note: string;
  /** The members' names, in the read model's order. */
  members: readonly string[];
}

export function SourceMembers(props: SourceMembersProps): VNode {
  return (
    <Band id={props.id} name={props.name} note={props.note}>
      <ul class="SourceMembers">
        {props.members.map((member, i) => (
          // Two members may share a name; the list never reorders.
          <li key={i} class="SourceMembers-item">
            {member}
          </li>
        ))}
      </ul>
    </Band>
  );
}
