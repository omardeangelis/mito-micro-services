import { useState } from "react"
import { type ContactDetail } from "@mito/contract/task"

const dayFormat = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  weekday: "long",
  day: "numeric",
  month: "long",
})

const timeFormat = new Intl.DateTimeFormat("it-IT", {
  timeZone: "Europe/Rome",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/**
 * The open alert of the contact, read-only (AC17): its day and time in Rome,
 * «· scaduto» when the deadline had already passed when the box was first
 * rendered (D11: "now" is read once, the box does not update while open), and
 * its message, which wraps when long.
 */
export function CustomerAlertBox({
  alert,
}: {
  alert: Pick<NonNullable<ContactDetail["alert"]>, "deadline"> &
    Partial<Pick<NonNullable<ContactDetail["alert"]>, "message">>
}) {
  const [openedAt] = useState(() => Date.now())
  const expired = alert.deadline.getTime() < openedAt
  return (
    <div className="rounded-card border-tag-amber-border bg-tag-amber-bg text-tag-amber-text mt-4 border px-4 py-3">
      <p className="text-sm font-medium [overflow-wrap:anywhere]">
        {`Alert di ${dayFormat.format(alert.deadline)} alle ore ${timeFormat.format(alert.deadline)}${expired ? " · scaduto" : ""}`}
      </p>
      {alert.message ? (
        <p className="mt-1 text-sm [overflow-wrap:anywhere]">{alert.message}</p>
      ) : null}
    </div>
  )
}
