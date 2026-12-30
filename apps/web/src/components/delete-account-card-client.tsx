"use client";

import { Download, Loader2, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import {
  exportJournalText,
  readLocalJournal,
  removeLocalAccountData,
} from "@/lib/game/local-journal";
import { useRouter } from "@/lib/navigation";

export function DeleteAccountCard() {
  const { user, userId, isGuest, refreshAuth } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!userId) return null;

  const requiresPassword = Boolean(user && !isGuest);
  const localEntries = readLocalJournal(userId);

  const handleExport = () => {
    const text = exportJournalText(localEntries);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `rebuzzle-journal-${new Date().toISOString().slice(0, 10)}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/user/account", {
        method: "DELETE",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Rebuzzle-Confirm": "delete-account",
          "X-Rebuzzle-Expected-User": userId,
        },
        body: JSON.stringify(requiresPassword ? { password } : {}),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        deletedUserId?: string;
        error?: string;
      };
      if (!response.ok || !payload.success) {
        setError(payload.error || "Could not delete your account.");
        setConfirmOpen(false);
        return;
      }
      const cleared = payload.deletedUserId === userId && removeLocalAccountData(userId);
      await refreshAuth();
      toast({
        title: "Account deleted",
        description: cleared
          ? "Your account and its journal notes have been removed."
          : "This browser may still have local copies of your notes.",
      });
      router.push("/");
    } catch {
      setError("Network error while deleting account. Try again.");
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 p-4 sm:px-5">
      <div className="space-y-1">
        <p className="font-medium text-destructive text-sm">Delete account</p>
        <p className="text-muted-foreground text-sm leading-relaxed">
          Permanently removes your Rebuzzle account, streak, medals, and synced journal notes. This
          cannot be undone.
        </p>
      </div>

      {localEntries.length > 0 ? (
        <div>
          <Button onClick={handleExport} size="sm" type="button" variant="outline">
            <Download aria-hidden className="mr-1.5 size-4" />
            Export journal first
          </Button>
        </div>
      ) : null}

      {requiresPassword ? (
        <div className="max-w-sm space-y-1.5">
          <Label htmlFor="delete-account-password">Confirm your current password</Label>
          <Input
            autoComplete="current-password"
            id="delete-account-password"
            name="currentPassword"
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Current password…"
            type="password"
            value={password}
          />
        </div>
      ) : null}

      {error ? (
        <p className="text-destructive text-sm" role="alert">
          {error}
        </p>
      ) : null}

      <div>
        <Button
          data-testid="deleteAccountButton"
          disabled={busy || (requiresPassword && !password)}
          onClick={() => setConfirmOpen(true)}
          size="sm"
          type="button"
          variant="destructive"
        >
          {busy ? (
            <Loader2 aria-hidden className="mr-1.5 size-4 animate-spin" />
          ) : (
            <Trash2 aria-hidden className="mr-1.5 size-4" />
          )}
          Delete my account…
        </Button>
      </div>

      <AlertDialog onOpenChange={setConfirmOpen} open={confirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Permanently delete your account?</AlertDialogTitle>
            <AlertDialogDescription>
              Your account, progress, medals, and journal notes will be permanently removed from
              Rebuzzle and this browser. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Keep account</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
            >
              {busy ? "Deleting…" : "Delete account"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
