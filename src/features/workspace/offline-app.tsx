import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { offlineState, removeOfflineApp, type OfflineState } from "@/lib/offline";

const messages = {
  off: "Save Cutout to reopen it without a connection. Models and workspaces are saved separately.",
  ready: "App files verified. You can reopen Cutout offline in this browser.",
  incomplete: "Some app files are missing or damaged. Reconnect to repair them.",
  waiting: "Update verified. Close all Cutout tabs to finish updating.",
  unsupported: "Offline restart needs HTTPS or localhost and a browser that allows site storage.",
  checking: "Checking app files…",
  saving: "Saving and checking app files…",
  removing: "Removing offline app files…",
  failed:
    "Couldn’t verify the offline app. Check your connection and available storage, then try again.",
};

export function OfflineApp() {
  const [state, setState] = useState<OfflineState | "checking" | "saving" | "removing" | "failed">(
    "checking",
  );
  useEffect(() => {
    let alive = true;
    void offlineState().then(
      (status) => {
        if (alive) setState(status);
      },
      () => {
        if (alive) setState("failed");
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  async function change(remove: boolean) {
    setState(remove ? "removing" : "saving");
    try {
      if (remove) await removeOfflineApp();
      setState(await offlineState(!remove));
    } catch {
      setState("failed");
    }
  }
  const busy = state === "checking" || state === "saving" || state === "removing";
  return (
    <section aria-label="Offline app" className="space-y-2">
      <h3 className="text-sm font-medium">Offline app</h3>
      <p aria-live="polite" className="edit-note">
        {messages[state]}
      </p>
      {state === "unsupported" || busy ? null : (
        <div className="editor-actions">
          {state === "waiting" ? null : (
            <Button size="sm" variant="secondary" onClick={() => void change(false)}>
              {state === "off"
                ? "Save app offline"
                : state === "ready"
                  ? "Check for updates"
                  : "Repair offline app"}
            </Button>
          )}
          {state !== "off" ? (
            <Button size="sm" variant="secondary" onClick={() => void change(true)}>
              Remove offline app
            </Button>
          ) : null}
        </div>
      )}
    </section>
  );
}
