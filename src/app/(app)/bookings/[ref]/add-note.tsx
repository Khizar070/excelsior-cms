"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LOCAL_NOTE_MAX } from "@/modules/bookings/limits";
import { addNoteAction as addNoteActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const addNoteAction = withSession(addNoteActionServer);

export function AddNote({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return setError("Write a note first.");
    setError(null);
    startTransition(async () => {
      const r = await addNoteAction({ bookingId, text });
      if (!r.ok) return setError(r.message);
      setText("");
      toast.success("Note added");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor="local-note">Add a local note</Label>
      <Textarea
        id="local-note"
        value={text}
        onChange={(e) => setText(e.target.value)}
        maxLength={LOCAL_NOTE_MAX}
        rows={2}
        aria-invalid={!!error}
        aria-describedby="local-note-help"
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p id="local-note-help" className={error ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
          {error ?? "Visible to staff only. Not sent to HolidayTaxis."}
        </p>
        <Button type="submit" className="min-h-11 lg:min-h-9" disabled={pending}>
          {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
          Add note
        </Button>
      </div>
    </form>
  );
}
