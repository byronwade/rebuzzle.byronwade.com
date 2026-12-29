import { Button, Heading, Link, Section, Text } from "@react-email/components";
import { type EmailChoice, emailChoices } from "../src/lib/notifications/email-preference";
import { BaseEmail } from "./components/base-email";
import { appBaseUrl, styles } from "./components/theme";

interface NotificationWelcomeEmailProps {
  choice?: EmailChoice;
  unsubscribeUrl?: string;
}

export function NotificationWelcomeEmail({
  choice = "daily",
  unsubscribeUrl,
}: NotificationWelcomeEmailProps) {
  const baseUrl = appBaseUrl();
  const { title, note, hourUtc } = emailChoices[choice];

  return (
    <BaseEmail
      preview={`You chose: ${title}. One email a day at most.`}
      unsubscribeUrl={unsubscribeUrl}
    >
      <Heading style={styles.h1}>One email a day, at most.</Heading>

      <Section style={styles.panel}>
        <Heading as="h2" style={styles.h2}>
          {title}
        </Heading>
        <Text style={{ ...styles.pSmall, marginBottom: 0 }}>
          {note} Sent around {String(hourUtc).padStart(2, "0")}:00 UTC.
        </Text>
      </Section>

      <Text style={styles.p}>
        A new puzzle opens at midnight where you are, whether or not you hear from us.
      </Text>

      <Section style={styles.ctaWrap}>
        <Button href={baseUrl} style={styles.cta}>
          Play today’s puzzle
        </Button>
      </Section>

      <Text style={styles.pSmall}>
        Pick a different email or turn it off in{" "}
        <Link href={`${baseUrl}/settings#reminders`} style={styles.link}>
          settings
        </Link>
        .
      </Text>
    </BaseEmail>
  );
}
