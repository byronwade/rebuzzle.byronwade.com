import { Button, Heading, Section, Text } from "@react-email/components";
import { BaseEmail } from "./components/base-email";
import { colors, fonts, styles } from "./components/theme";

interface StreakAtRiskEmailProps {
  username?: string;
  currentStreak: number;
  puzzleUrl: string;
  unsubscribeUrl?: string;
}

/** Says today's puzzle is still open. Never what a player stands to lose. */
export function StreakAtRiskEmail({
  username,
  currentStreak,
  puzzleUrl,
  unsubscribeUrl,
}: StreakAtRiskEmailProps) {
  return (
    <BaseEmail
      preview={`Solve it before midnight and your streak reaches ${currentStreak + 1} days.`}
      unsubscribeUrl={unsubscribeUrl}
    >
      <Heading style={styles.h1}>Today’s rebus is still open.</Heading>

      <Text style={styles.p}>
        {username ? `${username}, solve` : "Solve"} it before midnight where you are and your streak
        reaches {currentStreak + 1} days. A wrong answer won’t end it.
      </Text>

      <Section style={tileStyle}>
        <Text style={numberStyle}>{currentStreak}</Text>
        <Text style={labelStyle}>days in a row</Text>
      </Section>

      <Section style={styles.ctaWrap}>
        <Button href={puzzleUrl} style={styles.cta}>
          Play today’s puzzle
        </Button>
      </Section>
    </BaseEmail>
  );
}

const tileStyle = {
  ...styles.panel,
  backgroundColor: colors.tint,
  textAlign: "center" as const,
};

const numberStyle = {
  margin: "0",
  fontFamily: fonts.display,
  fontSize: "56px",
  fontWeight: "800" as const,
  lineHeight: "1.1",
  letterSpacing: "-0.04em",
  color: colors.blue,
};

const labelStyle = {
  margin: "0",
  fontSize: "15px",
  fontWeight: "600" as const,
  lineHeight: "1.5",
  color: colors.ink,
};
