import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail } from "./components/base-email";
import { appBaseUrl, colors, styles } from "./components/theme";

interface PasswordChangeEmailProps {
  username: string;
  timestamp: Date;
  ipAddress?: string;
}

export function PasswordChangeEmail({ username, timestamp, ipAddress }: PasswordChangeEmailProps) {
  // The server doesn't know the reader's zone, so the time says which one it is in.
  const when = timestamp.toLocaleString("en-US", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: "UTC",
  });

  return (
    <BaseEmail preview="If that wasn’t you, reset it now.">
      <Heading style={styles.h1}>Your password was changed.</Heading>

      <Text style={styles.p}>{username}, if that was you, there’s nothing more to do.</Text>

      <Section style={styles.panel}>
        <Text style={{ ...styles.pSmall, marginBottom: 0 }}>When: {when} UTC</Text>
        {ipAddress ? (
          <Text style={{ ...styles.pSmall, marginBottom: 0 }}>IP address: {ipAddress}</Text>
        ) : null}
      </Section>

      <Section style={styles.panelDanger}>
        <Heading as="h2" style={styles.h2}>
          Wasn’t you?
        </Heading>
        <Text style={dangerTextStyle}>
          Someone else may know your password. Reset it now.
        </Text>
      </Section>

      <Section style={styles.ctaWrap}>
        <Button href={`${appBaseUrl()}/forgot-password`} style={styles.cta}>
          Reset password
        </Button>
      </Section>
    </BaseEmail>
  );
}

const dangerTextStyle = {
  ...styles.pSmall,
  marginBottom: "0",
  color: colors.dangerInk,
};
