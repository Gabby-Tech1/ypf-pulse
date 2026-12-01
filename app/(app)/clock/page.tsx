"use client"

/** Clock in: the same as the + menu's pop-up, as a page of its own. Your clock-ins go to HR in YPF People. */
import { PageHeader } from "@/components/common"
import { ClockPanel } from "@/components/clock/clock-button"

export default function ClockPage() {
  return (
    <>
      <PageHeader title="Clock in" description="Clock in when you start work and out when you finish, with a selfie and your location. HR turns your days into your timesheet for payroll; only you and HR can see them." />
      <section className="surface mx-auto w-full max-w-xl space-y-6 p-5 sm:p-6"><ClockPanel /></section>
    </>
  )
}
