/**
 * Email Notification Service
 *
 * Uses Resend SDK for reliable email delivery
 * Integrates with React Email for template rendering
 */

import type { ReactElement } from "react";
import React from "react";
import { Resend } from "resend";
import { getAppUrl } from "@/lib/env";
import { renderEmailTemplateSync } from "../emails/render";
import type { EmailChoice } from "./email-preference";
import type { ReminderPace } from "./pace";
import { createUnsubscribeToken } from "./unsubscribe-token";

// Initialize Resend client lazily
let resend: Resend | null = null;

function getResendClient() {
  if (!resend && process.env.RESEND_API_KEY) {
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

export type EmailOptions = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  headers?: Record<string, string>;
};

export type EmailResult = {
  success: boolean;
  messageId?: string;
  error?: string;
};

/**
 * Send email using Resend
 */
export async function sendEmail(options: EmailOptions): Promise<EmailResult> {
  try {
    // Development mode check
    if (process.env.NODE_ENV === "development" && !process.env.RESEND_API_KEY) {
      // eslint-disable-next-line no-console
      console.log("[Email] Would send email:", {
        to: options.to,
        subject: options.subject,
      });
      return {
        success: true,
        messageId: `dev-${Date.now()}`,
      };
    }

    const client = getResendClient();

    if (!client) {
      return {
        success: false,
        error: "RESEND_API_KEY is not configured",
      };
    }

    const fromEmail =
      process.env.RESEND_FROM_EMAIL || process.env.FROM_EMAIL || "notifications@byronwade.com";

    const { data, error } = await client.emails.send({
      from: fromEmail,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text || options.html.replace(/<[^>]*>/g, ""),
      headers: options.headers,
    });

    if (error) {
      // The provider's message can quote the address, so log the kind and not the text.
      console.error("[Email] Resend API error:", error.name);
      return {
        success: false,
        error: error.message,
      };
    }

    return {
      success: true,
      messageId: data?.id,
    };
  } catch (error) {
    console.error("[Email] Send failed:", error instanceof Error ? error.name : "unknown");
    return {
      success: false,
      error: error instanceof Error ? error.message : "Unknown error",
    };
  }
}

/**
 * Send email from React Email component
 */
export async function sendEmailFromTemplate(
  component: ReactElement,
  to: string,
  subject: string,
  headers?: Record<string, string>
): Promise<EmailResult> {
  try {
    const { html, text } = await renderEmailTemplateSync(component);

    // Ensure html and text are strings
    const htmlString = typeof html === "string" ? html : String(html);
    const textString = typeof text === "string" ? text : String(text);

    return await sendEmail({
      to,
      subject,
      html: htmlString,
      text: textString,
      headers,
    });
  } catch (error) {
    console.error("[Email] Template rendering failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Template rendering failed",
    };
  }
}

/** Mail that a reader can turn off, from its footer or with their mail app's own button. */
async function sendSubscriptionEmail(
  email: string,
  subject: string,
  template: (unsubscribeUrl: string) => ReactElement
): Promise<EmailResult> {
  const page = new URL("/unsubscribe", getAppUrl());
  const button = new URL("/api/notifications/email/unsubscribe", getAppUrl());
  try {
    const token = await createUnsubscribeToken(email);
    for (const url of [page, button]) url.searchParams.set("token", token);
  } catch {
    return { success: false, error: "Could not create the unsubscribe link" };
  }
  return sendEmailFromTemplate(template(page.href), email, subject, {
    // RFC 8058: the app sends a POST to this address when its button is pressed.
    "List-Unsubscribe": `<${button.href}>`,
    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
  });
}

/**
 * Send signup welcome email
 */
export async function sendSignupWelcomeEmail(
  email: string,
  username: string
): Promise<EmailResult> {
  const { SignupWelcomeEmail } = await import("../../../emails/signup-welcome");
  return sendSubscriptionEmail(email, `Welcome to Rebuzzle, ${username}! 🎉`, (unsubscribeUrl) =>
    React.createElement(SignupWelcomeEmail, { username, unsubscribeUrl })
  );
}

/**
 * Send password reset email
 */
export async function sendPasswordResetEmail(
  email: string,
  username: string,
  resetUrl: string,
  expiryHours = 1
): Promise<EmailResult> {
  const { PasswordResetEmail } = await import("../../../emails/password-reset");
  return sendEmailFromTemplate(
    React.createElement(PasswordResetEmail, {
      username,
      resetUrl,
      expiryHours,
    }),
    email,
    "Reset your Rebuzzle password"
  );
}

/**
 * Send daily puzzle notification email (enhanced with React Email)
 */
export async function sendDailyPuzzleEmail(
  email: string,
  puzzleUrl: string,
  options: {
    username?: string;
    difficulty?: string;
    xp?: number;
    pace?: ReminderPace;
  }
): Promise<EmailResult> {
  const { DailyPuzzleEmail } = await import("../../../emails/daily-puzzle");
  return sendSubscriptionEmail(email, "Today’s Rebuzzle is ready", (unsubscribeUrl) =>
    React.createElement(DailyPuzzleEmail, { ...options, puzzleUrl, unsubscribeUrl })
  );
}

/**
 * Send blog post notification email
 */
export async function sendBlogPostEmail(
  email: string,
  options: {
    username?: string;
    postTitle: string;
    postExcerpt: string;
    postUrl: string;
    authorName?: string;
    featuredImageUrl?: string;
  }
): Promise<EmailResult> {
  const { BlogPostEmail } = await import("../../../emails/blog-post");
  return sendSubscriptionEmail(email, `📝 ${options.postTitle}`, (unsubscribeUrl) =>
    React.createElement(BlogPostEmail, { ...options, unsubscribeUrl })
  );
}

/**
 * Send notification welcome email
 */
export async function sendNotificationWelcomeEmail(
  email: string,
  choice?: EmailChoice
): Promise<EmailResult> {
  const { NotificationWelcomeEmail } = await import("../../../emails/notification-welcome");
  return sendSubscriptionEmail(email, "Your Rebuzzle email is on", (unsubscribeUrl) =>
    React.createElement(NotificationWelcomeEmail, { choice, unsubscribeUrl })
  );
}

/**
 * Send password change confirmation email
 */
export async function sendPasswordChangeEmail(
  email: string,
  username: string,
  timestamp: Date,
  ipAddress?: string
): Promise<EmailResult> {
  const { PasswordChangeEmail } = await import("../../../emails/password-change");
  return sendEmailFromTemplate(
    React.createElement(PasswordChangeEmail, {
      username,
      timestamp,
      ipAddress,
    }),
    email,
    "Your Rebuzzle password was changed"
  );
}

/** Evening email for players who chose the streak reminder and haven't played yet. */
export async function sendStreakAtRiskEmail(
  email: string,
  options: {
    username?: string;
    currentStreak: number;
    puzzleUrl: string;
  }
): Promise<EmailResult> {
  const { StreakAtRiskEmail } = await import("../../../emails/streak-at-risk");
  return sendSubscriptionEmail(email, "Today’s Rebuzzle is still open", (unsubscribeUrl) =>
    React.createElement(StreakAtRiskEmail, { ...options, unsubscribeUrl })
  );
}
