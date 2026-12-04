/** @jsxImportSource preact */
/**
 * The subscribe form in the footer (#145, board 32) in each of its six
 * states: resting, sending, sent, not an email address, already
 * subscribed, could not save. The form and its messages are the island
 * (`SubscribeForm.island.tsx`); a `sent` answer replaces the form with
 * Breaker the gull flying and the message, drawn here without script.
 * Styles: `SubscribeForm.css`.
 */
import type { VNode } from "preact";
import { Button } from "../../primitives/Button/Button.tsx";
import { Mascot } from "../Mascot/Mascot.tsx";
import type { SubscribeFormProps } from "./form.ts";
import SubscribeFormIsland from "./SubscribeForm.island.tsx";

export {
  isEmailAddress,
  type SubscribeAnswer,
  type SubscribeFormProps,
  type SubscribeState,
} from "./form.ts";

export function SubscribeForm(props: SubscribeFormProps): VNode {
  const { answer, ...rest } = props;
  if (answer?.kind !== "sent") {
    return <SubscribeFormIsland {...rest} {...(answer === undefined ? {} : { answer })} />;
  }
  return (
    <div class="SubscribeForm" data-state="sent">
      <p class="SubscribeForm-label">{props.label}</p>
      <div class="SubscribeForm-sent">
        {/* The words say what happened; the gull is decoration. */}
        <Mascot mascot="breaker" pose="flying" />
        {/* On the new page that answers the post, focus goes here so it is read out. */}
        <p class="SubscribeForm-sent-text" role="status" tabindex={-1} autofocus>
          <strong>{answer.title}</strong> {answer.text}
        </p>
      </div>
      <Button variant="secondary" href={answer.again.href}>
        {answer.again.text}
      </Button>
    </div>
  );
}
