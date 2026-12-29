import { CheckCircle2, Mail, XCircle } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import Layout from "@/components/Layout";
import { StatusPage } from "@/components/StatusPage";
import { Button } from "@/components/ui/button";
import { usePageData } from "@/lib/page-data";

export interface UnsubscribeSearch {
  email?: string;
  userId?: string;
  error?: string;
  success?: string;
}

/** Mail scanners open links, so opening this page asks. Only its button turns email off. */
function Question({ email, userId }: UnsubscribeSearch) {
  const link = new URLSearchParams(userId ? { userId } : { email: email ?? "" });
  return (
    <StatusPage
      actions={
        <>
          <form action={`/api/notifications/email/unsubscribe?${link}`} method="post">
            <Button className="w-full" size="lg" type="submit">
              Turn off emails
            </Button>
          </form>
          <Button asChild size="lg" variant="outline">
            <Link href="/settings#reminders">Pick a different email</Link>
          </Button>
        </>
      }
      description={
        email ? (
          <>
            <strong className="break-all font-medium text-foreground">{email}</strong> won’t get any
            more reminders.
          </>
        ) : (
          "You won’t get any more reminders."
        )
      }
      icon={Mail}
      title="Turn off Rebuzzle emails?"
    />
  );
}

export default function UnsubscribePage() {
  const search = usePageData<UnsubscribeSearch>();
  const settings = (
    <Button asChild size="lg" variant="outline">
      <Link href="/settings#reminders">Email settings</Link>
    </Button>
  );
  const play = (
    <Button asChild size="lg">
      <Link href="/">Back to the puzzle</Link>
    </Button>
  );

  return (
    <Layout>
      {search.error ? (
        <StatusPage
          actions={settings}
          description="Open the link in your email again, or turn emails off in settings."
          icon={XCircle}
          title="That didn’t go through."
          tone="destructive"
        />
      ) : search.success ? (
        <StatusPage
          actions={
            <>
              {play}
              {settings}
            </>
          }
          description="You won’t get any more reminder emails. You can turn them back on in settings."
          icon={CheckCircle2}
          title="You’re unsubscribed."
          tone="success"
        />
      ) : search.email || search.userId ? (
        <Question {...search} />
      ) : (
        <StatusPage
          actions={settings}
          description="Open the link in your email, or turn emails off in settings."
          icon={Mail}
          title="This link has no email address."
        />
      )}
    </Layout>
  );
}
