import AdminNav from "@/components/admin-nav";
import CrudSection, { type Field } from "@/components/crud-section";
import SettingToggle from "@/components/setting-toggle";
import { Badge, Card, PageHeader } from "@/components/ui";
import { requireSuperadmin } from "@/lib/auth";
import { getDomains, getSetting, getWhitelist } from "@/lib/platform-data";

export const dynamic = "force-dynamic";

const DOMAIN_FIELDS: Field[] = [
  { name: "domain", label: "Domain", required: true, mono: true, placeholder: "columbia.edu" },
  { name: "note", label: "Note", placeholder: "Students and staff." },
  { name: "enabled", label: "enabled", type: "checkbox" },
];

const EMAIL_FIELDS: Field[] = [
  { name: "email", label: "Email", required: true, mono: true, placeholder: "guest@example.com" },
  { name: "note", label: "Note", placeholder: "Visiting judge." },
  { name: "enabled", label: "enabled", type: "checkbox" },
];

export default async function AccessPage() {
  const { profile } = await requireSuperadmin();
  const [domains, whitelist, setting] = await Promise.all([
    getDomains(),
    getWhitelist(),
    getSetting("enforce_signup_restrictions"),
  ]);

  const enforcing = setting === true;

  return (
    <>
      <AdminNav profile={profile} />
      <div className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Access"
          title="Who may sign up"
          description="Allowed domains and individual exceptions. The lists are always editable; whether they are enforced is a separate switch."
        />

        <Card
          title={
            enforcing ? "Enforcement is ON" : "Enforcement is OFF — anyone may sign in"
          }
          className="mb-6"
        >
          <p className="mb-4 text-sm text-muted">
            With enforcement on, a new sign-in is refused unless the address
            matches an enabled domain or sits in the whitelist. Three exemptions
            are built into{" "}
            <code className="font-mono text-foreground">signup_allowed()</code>{" "}
            so turning it on cannot lock anyone out: admins always pass, anyone
            who already has a profile always passes, and a disabled row stops
            counting immediately.
          </p>
          <SettingToggle settingKey="enforce_signup_restrictions" enabled={enforcing} />
        </Card>

        <section className="mb-10">
          <h2 className="mb-3 text-sm font-semibold">Allowed signup domains</h2>
          <CrudSection
            table="allowed_signup_domains"
            fields={DOMAIN_FIELDS}
            rows={domains.map((domain) => ({
              id: domain.id,
              values: { ...domain },
              summary: (
                <>
                  <p className="flex items-center gap-2 font-mono text-sm font-medium">
                    @{domain.domain}
                    {!domain.enabled && <Badge tone="warn">disabled</Badge>}
                  </p>
                  {domain.note ? (
                    <p className="mt-1 text-sm text-muted">{domain.note}</p>
                  ) : null}
                </>
              ),
            }))}
          />
        </section>

        <section>
          <h2 className="mb-3 text-sm font-semibold">Whitelisted e-mail addresses</h2>
          <CrudSection
            table="whitelisted_emails"
            fields={EMAIL_FIELDS}
            rows={whitelist.map((entry) => ({
              id: entry.id,
              values: { ...entry },
              summary: (
                <>
                  <p className="flex items-center gap-2 font-mono text-sm font-medium">
                    {entry.email}
                    {!entry.enabled && <Badge tone="warn">disabled</Badge>}
                  </p>
                  {entry.note ? (
                    <p className="mt-1 text-sm text-muted">{entry.note}</p>
                  ) : null}
                </>
              ),
            }))}
            empty="No individual exceptions."
          />
        </section>
      </div>
    </>
  );
}
