/// <reference lib="webworker" />

// Shows the daily reminder and opens the game when it is tapped. There is no
// fetch handler on purpose: pages and puzzles always come from the network, so
// this worker can never show an old board.
const NOTES = {
  daily: {
    title: "Today’s rebus is ready",
    body: "Three scored guesses are waiting for you.",
  },
  // While a player is away the daily one slows down, then stops, and says so.
  weekly: {
    title: "Today’s rebus is ready",
    body: "You’ll hear from us once a week until you play again.",
  },
  last: {
    title: "Today’s rebus is ready",
    body: "This is the last reminder until you play again.",
  },
  test: {
    title: "Reminders are on",
    body: "This is how your daily reminder will look.",
  },
};

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  // Earlier versions kept copies of pages. Clear those and nothing else.
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => name.startsWith("rebuzzle-")).map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("push", (event) => {
  let kind = "daily";
  try {
    const sent = event.data?.json()?.kind;
    if (Object.hasOwn(NOTES, sent)) kind = sent;
  } catch {
    // Browsers expect every push to show something, so fall back to the reminder.
  }
  const { title, body } = NOTES[kind];
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-192x192.png",
      // Android keeps only the outline of a badge.
      badge: "/badge-96x96.png",
      // A newer reminder replaces an unread one instead of stacking up.
      tag: kind === "test" ? "rebuzzle-test" : "rebuzzle-daily",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const game = windows.find((client) => new URL(client.url).pathname === "/");
      return game ? game.focus() : self.clients.openWindow("/");
    })
  );
});
