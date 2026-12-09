import { Ban, CircleCheck, Link2, Plus, ShieldCheck, UserRound } from "lucide-react"
import type { Metadata } from "next"
import { Suspense } from "react"

import { EmptyState } from "@/components/feedback/empty-state"
import { ModulePending } from "@/components/feedback/module-pending"
import { CardSkeleton, TableSkeleton } from "@/components/feedback/skeletons"
import { StatusBadge } from "@/components/feedback/status-badge"
import { PageHeader } from "@/components/layout/page-header"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { formatDateTime, isoString } from "@/lib/dates"
import { initialsFor } from "@/lib/initials"
import { requireAdmin } from "@/server/auth"
import { listAdministrators } from "@/server/queries/administrators"
import { countRows } from "@/server/queries/counts"
import { getSettings } from "@/server/queries/settings"

export const metadata: Metadata = { title: "People & access" }

export default function UsersPage() {
  return (
    <>
      <PageHeader
        title="People & access"
        description="Administrators who manage FormFlow, the respondents who answer your forms, and their personal links."
      />
      <Tabs defaultValue="administrators" className="gap-4">
        <TabsList>
          <TabsTrigger value="administrators">Administrators</TabsTrigger>
          <TabsTrigger value="respondents">Respondents</TabsTrigger>
          <TabsTrigger value="links">Personal links</TabsTrigger>
        </TabsList>
        <TabsContent value="administrators">
          <Suspense fallback={<TableSkeleton rows={2} columns={4} />}>
            <Administrators />
          </Suspense>
        </TabsContent>
        <TabsContent value="respondents">
          <Suspense fallback={<CardSkeleton />}>
            <Respondents />
          </Suspense>
        </TabsContent>
        <TabsContent value="links">
          <Suspense fallback={<CardSkeleton />}>
            <PersonalLinks />
          </Suspense>
        </TabsContent>
      </Tabs>
    </>
  )
}

async function Administrators() {
  const admin = await requireAdmin()
  if (admin.status === "preview") {
    return (
      <div className="rounded-lg bg-card shadow-xs ring-1 ring-border">
        <EmptyState
          icon={ShieldCheck}
          title="No administrators in preview mode"
          description="Once the database is connected, the super administrator you create with the README's bootstrap step is listed here."
        />
      </div>
    )
  }

  const [administrators, settings] = await Promise.all([listAdministrators(admin), getSettings(admin)])
  const region = { timezone: settings.timezone, locale: settings.locale }

  return (
    <div className="overflow-hidden rounded-lg bg-card shadow-xs ring-1 ring-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Administrator</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Last sign-in</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {administrators.map((person) => (
            <TableRow key={person.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary-soft text-xs font-semibold text-primary-soft-foreground">
                      {initialsFor(person.full_name, person.email)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="truncate font-medium">
                      {person.full_name ?? <span className="text-muted-foreground">Name not set</span>}
                      {person.id === admin.userId ? (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>
                      ) : null}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">{person.email}</div>
                  </div>
                </div>
              </TableCell>
              <TableCell>{person.role === "super_admin" ? "Super administrator" : "No access"}</TableCell>
              <TableCell>
                {person.is_active ? (
                  <StatusBadge tone="success" icon={CircleCheck}>
                    Active
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral" icon={Ban}>
                    Deactivated
                  </StatusBadge>
                )}
              </TableCell>
              <TableCell className="text-text-secondary tabular-nums">
                {person.last_sign_in_at ? (
                  <time dateTime={isoString(person.last_sign_in_at)}>
                    {formatDateTime(person.last_sign_in_at, region)}
                  </time>
                ) : (
                  "Never"
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

async function Respondents() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "respondents") : null
  return (
    <ModulePending
      icon={UserRound}
      emptyTitle="No respondents yet"
      noun={["respondent", "respondents"]}
      existing={existing}
      description="Add the people who answer your forms by name, assign them the sites or locations they report for, and hand a site over to someone else from a chosen date."
      action={
        <Button disabled>
          <Plus data-icon="inline-start" aria-hidden />
          Add respondent
        </Button>
      }
      phase={6}
      phaseText="Respondents and site assignments arrive with people and recurring reports"
    />
  )
}

async function PersonalLinks() {
  const admin = await requireAdmin()
  const existing = admin.status === "admin" ? await countRows(admin, "form_access_tokens") : null
  return (
    <ModulePending
      icon={Link2}
      emptyTitle="No personal links yet"
      noun={["personal link", "personal links"]}
      existing={existing}
      description="Each respondent gets a private link to a form that only shows their own sites. Copy it, export the list for WhatsApp, or revoke it."
      phase={6}
      phaseText="Personal links arrive with people and recurring reports"
    />
  )
}
