import { useState } from "react";
import {
  IconLibraryPhoto,
  IconPhotoPlus,
  IconMessageCircle,
} from "@tabler/icons-react";
import type { Plan } from "./billing";
import woodland from "./woodland.webp";

const benefits = [
  [
    IconLibraryPhoto,
    "Room for every memory",
    "No fixed photo limit for personal use.",
  ],
  [
    IconPhotoPlus,
    "Remember in greater detail",
    "Higher-quality new photo uploads.",
  ],
  [
    IconMessageCircle,
    "Your personal Companion",
    "An optional weekly reflection on your movement.",
  ],
] as const;

export function PlanChoice({
  plans,
  busy,
  purchase,
}: {
  plans: Plan[];
  busy: boolean;
  purchase: (plan: Plan) => void;
}) {
  const [period, choose] = useState<Plan["period"]>("year");
  const available = plans
    .filter((plan) => plan.price.trim())
    .sort((a, b) => (a.period === b.period ? 0 : a.period === "year" ? -1 : 1));
  const selected =
    available.find((plan) => plan.period === period) ?? available[0];
  if (!selected) return null;
  return (
    <>
      <fieldset className="space-y-2 min-w-0" disabled={busy}>
        <legend className="sr-only">Choose a membership</legend>
        {available.map((plan) => (
          <label key={plan.period} className="plus-plan">
            <input
              type="radio"
              name="membership"
              checked={selected === plan}
              onChange={() => choose(plan.period)}
            />
            <span className="flex flex-1 items-center justify-between flex-wrap gap-x-2 gap-y-1">
              <strong>
                {plan.period === "year" ? "Annual" : "Monthly"} membership
              </strong>
              <span className="plus-price">
                <strong>{plan.price}</strong> / {plan.period}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        className="plus-buy"
        aria-describedby="plus-renewal"
        disabled={busy}
        onClick={() => purchase(selected)}
      >
        Become a Plus member
      </button>
      <p id="plus-renewal" className="plus-fine" aria-live="polite">
        {selected.price} billed{" "}
        {selected.period === "year" ? "annually" : "monthly"}. Renews
        automatically until cancelled. Cancel through your purchase provider.
      </p>
    </>
  );
}

export function Upgrade({
  plans,
  busy,
  purchase,
  close,
}: {
  plans: Plan[];
  busy: boolean;
  purchase: (plan: Plan) => void;
  close: () => void;
}) {
  return (
    <div className="plus-layout">
      <div className="text-center">
        <div className="plus-photos" aria-hidden="true">
          <img
            src={woodland}
            alt=""
            width="960"
            height="400"
            onError={(e) => {
              e.currentTarget.hidden = true;
            }}
          />
        </div>
        <h3 className="plus-headline">Keep the moments that move you.</h3>
        <p className="plus-muted">
          More memories. More meaning. No more pressure.
        </p>
      </div>
      <div className="min-w-0">
        <ul className="space-y-4 pb-4 mb-4 border-b plus-divider">
          {benefits.map(([Icon, title, body]) => (
            <li className="flex gap-3" key={title}>
              <Icon
                size={22}
                stroke={1.7}
                aria-hidden="true"
                className="plus-ink shrink-0 mt-0.5"
              />
              <div>
                <strong className="block text-[0.9375rem]">{title}</strong>
                <p className="plus-muted mt-0.5">{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <PlanChoice plans={plans} busy={busy} purchase={purchase} />
        <button
          type="button"
          onClick={close}
          className="plus-ink w-full min-h-11 font-semibold hover:underline"
        >
          Continue with MoveNotes Free
        </button>
      </div>
    </div>
  );
}
