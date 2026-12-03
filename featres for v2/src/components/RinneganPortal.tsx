import { useRef, type PointerEvent } from "react";
import {
  useWorldNavigate,
  WORLD_TRANSITION_EVENT,
} from "../lib/worldTransition";

type Props = {
  compact?: boolean;
  showLabel?: boolean;
  label?: string;
  onEnter?: () => void;
};

/** A breathing purple eye that watches the cursor and opens the room on click. */
export function RinneganPortal({
  compact = false,
  showLabel = true,
  label = "Enter the Psychedelic Minds room",
  onEnter,
}: Props) {
  const enterWorld = useWorldNavigate();
  const ref = useRef<HTMLButtonElement | null>(null);

  const enter = () => {
    if (!onEnter) {
      enterWorld("/drops/psychedelic-minds?entered=1");
      return;
    }
    window.dispatchEvent(new CustomEvent(WORLD_TRANSITION_EVENT));
    window.setTimeout(onEnter, 720);
  };

  const trackGaze = (event: PointerEvent<HTMLButtonElement>) => {
    const node = ref.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - 0.5) * 16;
    const y = ((event.clientY - rect.top) / rect.height - 0.5) * 10;
    node.style.setProperty("--gaze-x", `${x.toFixed(1)}px`);
    node.style.setProperty("--gaze-y", `${y.toFixed(1)}px`);
  };

  const resetGaze = () => {
    const node = ref.current;
    if (!node) return;
    node.style.setProperty("--gaze-x", "0px");
    node.style.setProperty("--gaze-y", "0px");
  };

  return (
    <button
      ref={ref}
      type="button"
      className={`rinnegan-portal${compact ? " rinnegan-portal--compact" : ""}`}
      onPointerMove={trackGaze}
      onPointerLeave={resetGaze}
      onClick={enter}
      aria-label={label}
    >
      <span className="rinnegan-pair" aria-hidden="true">
        {[0, 1].map((index) => (
          <span
            className={`rinnegan-eye rinnegan-eye--${index + 1}`}
            key={index}
          >
            <i className="rinnegan-iris" />
            <i className="rinnegan-ring" />
            <i className="rinnegan-tomoe rinnegan-tomoe--one" />
            <i className="rinnegan-tomoe rinnegan-tomoe--two" />
            <i className="rinnegan-tomoe rinnegan-tomoe--three" />
            <i className="rinnegan-pupil" />
            <i className="rinnegan-lid" />
          </span>
        ))}
      </span>
      {showLabel && (
        <span className="rinnegan-label">
          ENTER THE ROOM <span aria-hidden="true">↗</span>
        </span>
      )}
      <span className="rinnegan-charge" aria-hidden="true" />
    </button>
  );
}
