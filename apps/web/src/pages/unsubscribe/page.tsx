import { CheckCircle2, Mail, XCircle } from "lucide-react";
import { AppLink as Link } from "@/components/AppLink";
import Layout from "@/components/Layout";
import { StatusPage } from "@/components/StatusPage";
import { Button } from "@/components/ui/button";
import { usePageData } from "@/lib/page-data";

export interface UnsubscribeSearch {
  token?: string;
  error?: string;
  success?: string;
}

/** Mail scanners open links, so opening this page asks. Only its button turns email off. */
function Question({ token }: { token: string }) {
  return (
    <StatusPage
      actions={
        <>
          <form action="/api/notifications/email/unsubscribe" method="post">
            <input name="token" type="hidden" value={token} />
            <Button className="w-full" size="lg" type="submit">
              Turn off emails
            </Button>
          </form>
          <Button asChild size="lg" variant="outline">
            <Link href="/settings#reminders">Email settings</Link>
          </Button>
        </>
      }
      description="This stops reminders for the address that received this email."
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
      {search.error === "server-error" ? (
        <StatusPage
          actions={settings}
          description="Open the link in your email again, or turn emails off in settings."
          icon={XCircle}
          title="That didn’t go through."
          tone="destructive"
        />
      ) : search.success === "true" ? (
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
      ) : search.token ? (
        <Question token={search.token} />
      ) : (
        <StatusPage
          actions={settings}
          description="Use the link in your latest reminder, or turn emails off in settings."
          icon={Mail}
          title="This link is no longer valid."
        />
      )}
    </Layout>
  );
}
