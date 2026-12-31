import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail } from "./components/base-email";
import { colors, fonts, styles } from "./components/theme";

interface PasswordResetEmailProps {
  username: string;
  resetUrl: string;
  expiryHours?: number;
}

export function PasswordResetEmail({
  username,
  resetUrl,
  expiryHours = 1,
}: PasswordResetEmailProps) {
  const expiry = `${expiryHours} hour${expiryHours === 1 ? "" : "s"}`;

  return (
    <BaseEmail preview={`The link works for ${expiry}.`}>
      <Heading style={styles.h1}>Choose a new password.</Heading>

      <Text style={styles.p}>
        {username}, someone asked to reset the password on this account. If that was you, use the
        button below. The link works for {expiry}.
      </Text>

      <Section style={styles.ctaWrap}>
        <Button href={resetUrl} style={styles.cta}>
          Reset password
        </Button>
      </Section>

      <Text style={styles.pSmall}>Or paste this link into your browser:</Text>
      <Text style={linkBoxStyle}>{resetUrl}</Text>

      <Text style={styles.pSmall}>
        If it wasn’t you, ignore this email. Nothing changes until the link is used, so don’t share
        it. We’ll never ask for your password.
      </Text>
    </BaseEmail>
  );
}

const linkBoxStyle = {
  margin: "0 0 16px",
  padding: "12px 14px",
  backgroundColor: colors.canvas,
  borderRadius: "14px",
  fontFamily: fonts.mono,
  fontSize: "12px",
  lineHeight: "1.5",
  color: colors.ink,
  wordBreak: "break-all" as const,
};
