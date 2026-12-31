import { Button, Heading, Link, Section, Text } from "@react-email/components";
import { BaseEmail } from "./components/base-email";
import { appBaseUrl, styles } from "./components/theme";

interface SignupWelcomeEmailProps {
  username: string;
  unsubscribeUrl?: string;
}

export function SignupWelcomeEmail({ username, unsubscribeUrl }: SignupWelcomeEmailProps) {
  const baseUrl = appBaseUrl();

  return (
    <BaseEmail
      preview={`${username}, your first rebus is ready.`}
      unsubscribeUrl={unsubscribeUrl}
    >
      <Heading style={styles.h1}>Welcome to the daily aha.</Heading>

      <Text style={styles.p}>
        {username}, Rebuzzle is one picture puzzle a day. The letters, the pictures and where they
        sit all stand for a word or phrase you know.
      </Text>

      <Section style={styles.panel}>
        <Heading as="h2" style={styles.h2}>
          Good to know
        </Heading>
        <Text style={styles.pSmall}>
          You get three scored guesses. After that you can keep trying for fun.
        </Text>
        <Text style={styles.pSmall}>A new puzzle opens at midnight where you are.</Text>
        <Text style={{ ...styles.pSmall, marginBottom: 0 }}>
          Every daily puzzle you finish earns XP, even one that beats you.
        </Text>
      </Section>

      <Section style={styles.ctaWrap}>
        <Button href={baseUrl} style={styles.cta}>
          Play today’s puzzle
        </Button>
      </Section>

      <Text style={styles.pSmall}>
        Reminder emails go out once a day at most, and only on days you haven’t played. Turn them on
        or off in{" "}
        <Link href={`${baseUrl}/settings#reminders`} style={styles.link}>
          settings
        </Link>
        .
      </Text>
    </BaseEmail>
  );
}
