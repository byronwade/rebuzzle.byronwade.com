import { Button, Column, Heading, Row, Section, Text } from "@react-email/components";
import { levelLine } from "../src/lib/progression/copy";
import { levelProgress } from "../src/lib/progression/levels";
import type { ReminderPace } from "../src/lib/notifications/pace";
import { BaseEmail } from "./components/base-email";
import { colors, styles } from "./components/theme";

interface DailyPuzzleEmailProps {
  username?: string;
  puzzleUrl: string;
  /** The tier's name, such as "Hard". */
  difficulty?: string;
  /** The player's total XP, once it has been counted. */
  xp?: number;
  pace?: ReminderPace;
  unsubscribeUrl?: string;
}

/** Someone who stopped playing hears why this comes less often. */
const paceNotes: Partial<Record<ReminderPace, string>> = {
  weekly:
    "You haven’t played for a while, so this email comes once a week now. Play a daily puzzle and it comes every day again.",
  last: "You haven’t played for eight weeks, so this is the last one until you play again.",
};

export function DailyPuzzleEmail({
  username,
  puzzleUrl,
  difficulty,
  xp,
  pace = "daily",
  unsubscribeUrl,
}: DailyPuzzleEmailProps) {
  const progress = xp ? levelProgress(xp) : null;
  const paceNote = paceNotes[pace];
  const facts = [
    ...(difficulty ? [{ label: "Difficulty", value: difficulty }] : []),
    ...(progress ? [{ label: `Level ${progress.level}`, value: levelLine(progress) }] : []),
  ];

  return (
    <BaseEmail
      preview="Three scored guesses, and until midnight to use them."
      unsubscribeUrl={unsubscribeUrl}
    >
      <Heading style={styles.h1}>Today’s rebus is ready.</Heading>

      <Text style={styles.p}>
        {username ? `${username}, you` : "You"} have three scored guesses and until midnight where
        you are. Hints are there if you get stuck.
      </Text>

      {facts.length > 0 ? (
        <Section style={styles.panel}>
          <Row>
            {facts.map(({ label, value }) => (
              <Column key={label} style={factStyle}>
                <Text style={labelStyle}>{label}</Text>
                <Text style={valueStyle}>{value}</Text>
              </Column>
            ))}
          </Row>
        </Section>
      ) : null}

      <Section style={styles.ctaWrap}>
        <Button href={puzzleUrl} style={styles.cta}>
          Play today’s puzzle
        </Button>
      </Section>

      {paceNote ? <Text style={noteStyle}>{paceNote}</Text> : null}
    </BaseEmail>
  );
}

const noteStyle = {
  ...styles.p,
  fontSize: "15px",
  color: colors.muted,
};

const factStyle = {
  width: "50%",
  verticalAlign: "top" as const,
};

const labelStyle = {
  margin: "0",
  fontSize: "13px",
  lineHeight: "1.5",
  color: colors.muted,
};

const valueStyle = {
  margin: "0",
  fontSize: "17px",
  fontWeight: "600" as const,
  lineHeight: "1.4",
  color: colors.ink,
};
