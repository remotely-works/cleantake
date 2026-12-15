import { isAdmin } from "@/lib/auth.mjs";
import { Checkout } from "./Checkout";
import { getSql } from "@/db/client.mjs";
import { orgUsageSummary } from "@/lib/billing.mjs";
import { requireWorkspace, type OrgParams } from "@/lib/workspace";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default async function SettingsPage({ params }: OrgParams) {
  const { org } = await params;
  const viewer = await requireWorkspace(org, "/settings");
  const sql = getSql();
  const [usage, [settings]] = await Promise.all([orgUsageSummary(sql, viewer.org_id), sql`SELECT retention_days FROM orgs WHERE id = ${viewer.org_id}`]);
  return <main className="workpage"><header className="page-head"><h1>Settings</h1></header>
    <section className="panel inset"><h2>Organization</h2><dl className="facts">
      <div><dt>Name</dt><dd>{viewer.org_name}</dd></div>
      <div><dt>Slack channel</dt><dd>{viewer.slack_channel_name || "Unconfigured"}</dd></div>
      <div><dt>Retention</dt><dd>{settings.retention_days} days</dd></div>
    </dl></section>
    <section className="panel inset"><h2>Usage and billing</h2><dl className="facts">
      <div><dt>Subscription</dt><dd className="role">{usage.subscription_status}</dd></div>
      <div><dt>Seats</dt><dd>{usage.subscription_status !== "inactive" && `${usage.seat_limit} · `}{usd.format(usage.seat_price_usd)} per seat / month</dd></div>
      <div><dt>Spend this month</dt><dd>{usd.format(usage.monthly_spent_cents / 100)}</dd></div>
      <div><dt>Monthly spend cap</dt><dd>{usage.monthly_spend_cap_cents > 0 ? usd.format(usage.monthly_spend_cap_cents / 100) : "Uncapped"}</dd></div>
      {usage.by_kind.map(row => <div key={row.kind}><dt className="role">{row.kind}</dt><dd>{row.calls} calls · {usd.format(row.cost_cents / 100)}</dd></div>)}
    </dl>
    {isAdmin(viewer.role) && usage.subscription_status === "inactive" && <Checkout org={org} />}
    </section></main>;
}
