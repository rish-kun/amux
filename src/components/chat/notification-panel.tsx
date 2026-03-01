import { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, Shield, CheckCircle, XCircle, Clock, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { useChatStore } from '@/stores/chat-store';
import { respondToPermission } from '@/lib/commands';
import type { AcpPermissionRequest } from '@/lib/types';

interface NotificationPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function NotificationPanel({ open, onOpenChange }: NotificationPanelProps) {
  const pendingPermissions = useChatStore((s) => s.pendingPermissions);
  const sessions = useChatStore((s) => s.sessions);
  const resolvePermission = useChatStore((s) => s.resolvePermission);
  const [respondingIds, setRespondingIds] = useState<Set<string>>(new Set());
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Array<{ request: AcpPermissionRequest; approved: boolean; respondedAt: string }>>([]);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Focus trap: when panel opens, save previous focus, focus the panel, trap Tab
  useEffect(() => {
    if (!open) {
      // Restore focus when closing
      if (previousFocusRef.current) {
        previousFocusRef.current.focus();
        previousFocusRef.current = null;
      }
      return;
    }

    // Save the currently focused element so we can restore it later
    previousFocusRef.current = document.activeElement as HTMLElement;

    // Focus the panel after it renders
    requestAnimationFrame(() => {
      panelRef.current?.focus();
    });
  }, [open]);

  // Trap focus within panel + Escape to close
  const handlePanelKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onOpenChange(false);
        return;
      }

      if (e.key !== 'Tab') return;

      const panel = panelRef.current;
      if (!panel) return;

      const focusable = panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    [onOpenChange]
  );

  const getAgentIdForSession = (sessionId: string): string | null => {
    const session = Object.values(sessions).find((s) => s.id === sessionId);
    return session?.agent_id ?? null;
  };

  const handleRespond = async (permission: AcpPermissionRequest, approved: boolean) => {
    const agentId = getAgentIdForSession(permission.session_id);
    if (!agentId) {
      console.error('Could not resolve agent_id for session:', permission.session_id);
      return;
    }

    setRespondingIds((prev) => new Set([...prev, permission.request_id]));
    try {
      await respondToPermission(agentId, permission.request_id, approved);
      resolvePermission(permission.request_id);
      setHistory((prev) => [
        { request: permission, approved, respondedAt: new Date().toISOString() },
        ...prev,
      ]);
    } catch (err) {
      console.error('Failed to respond to permission:', err);
    } finally {
      setRespondingIds((prev) => {
        const next = new Set(prev);
        next.delete(permission.request_id);
        return next;
      });
    }
  };

  const handleBulkApprove = async () => {
    for (const perm of pendingPermissions) {
      await handleRespond(perm, true);
    }
  };

  const handleBulkDeny = async () => {
    for (const perm of pendingPermissions) {
      await handleRespond(perm, false);
    }
  };

  if (!open) return null;

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Notification panel"
      tabIndex={-1}
      onKeyDown={handlePanelKeyDown}
      className="fixed inset-y-0 right-0 z-50 w-80 border-l bg-background shadow-lg flex flex-col animate-in slide-in-from-right duration-200 focus:outline-none"
    >      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
        <div className="flex items-center gap-2">
          <Bell className="size-4" />
          <span className="font-semibold text-sm">Notifications</span>
          {pendingPermissions.length > 0 && (
            <Badge variant="destructive" className="text-xs px-1.5 py-0 min-w-[20px] text-center">
              {pendingPermissions.length}
            </Badge>
          )}
        </div>
        <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)} aria-label="Close notification panel">
          <XCircle className="size-4" />
        </Button>
      </div>

      {/* Pending permissions */}
      <ScrollArea className="flex-1">
        <div className="p-3 space-y-3">
          {pendingPermissions.length === 0 && !showHistory && (
            <div className="text-center py-8 text-muted-foreground">
              <Shield className="size-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No pending requests</p>
            </div>
          )}

          {/* Bulk actions */}
          {pendingPermissions.length > 1 && (
            <div className="flex items-center gap-2 pb-2">
              <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={handleBulkDeny} aria-label="Deny all pending permissions">
                Deny All
              </Button>
              <Button size="sm" variant="default" className="flex-1 text-xs" onClick={handleBulkApprove} aria-label="Approve all pending permissions">
                Approve All
              </Button>
            </div>
          )}

          {/* Pending permission cards */}
          {pendingPermissions.map((perm) => (
            <NotificationCard
              key={perm.request_id}
              permission={perm}
              isResponding={respondingIds.has(perm.request_id)}
              onRespond={(approved) => handleRespond(perm, approved)}
            />
          ))}

          {/* History toggle */}
          {history.length > 0 && (
            <>
              <Separator />
              <button
                className="flex items-center gap-2 w-full text-xs text-muted-foreground hover:text-foreground transition-colors py-1"
                onClick={() => setShowHistory(!showHistory)}
              >
                <Clock className="size-3" />
                <span>History ({history.length})</span>
                {showHistory ? <ChevronUp className="size-3 ml-auto" /> : <ChevronDown className="size-3 ml-auto" />}
              </button>

              {showHistory && (
                <div className="space-y-2">
                  {history.map((item, i) => (
                    <HistoryCard key={`${item.request.request_id}-${i}`} item={item} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}

// ---------- Sub-components ----------

function NotificationCard({
  permission,
  isResponding,
  onRespond,
}: {
  permission: AcpPermissionRequest;
  isResponding: boolean;
  onRespond: (approved: boolean) => void;
}) {
  return (
    <div className="border rounded-lg p-3 space-y-2 bg-card">
      <div className="flex items-center gap-2">
        <Shield className="size-3.5 text-amber-500 shrink-0" />
        <span className="text-xs font-medium truncate">{permission.tool_name}</span>
        {permission.tool_kind && (
          <Badge variant="secondary" className="text-[10px] px-1 py-0">
            {permission.tool_kind}
          </Badge>
        )}
      </div>
      {permission.description && (
        <p className="text-xs text-muted-foreground line-clamp-2">{permission.description}</p>
      )}
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="flex-1 h-7 text-xs"
          disabled={isResponding}
          onClick={() => onRespond(false)}
          aria-label={`Deny ${permission.tool_name} permission`}
        >
          Deny
        </Button>
        <Button
          size="sm"
          variant="default"
          className="flex-1 h-7 text-xs"
          disabled={isResponding}
          onClick={() => onRespond(true)}
          aria-label={`Approve ${permission.tool_name} permission`}
        >
          Approve
        </Button>
      </div>
    </div>
  );
}

function HistoryCard({
  item,
}: {
  item: { request: AcpPermissionRequest; approved: boolean; respondedAt: string };
}) {
  return (
    <div className="border rounded-lg p-2.5 bg-muted/30 opacity-70">
      <div className="flex items-center gap-2">
        {item.approved ? (
          <CheckCircle className="size-3.5 text-green-500 shrink-0" />
        ) : (
          <XCircle className="size-3.5 text-red-500 shrink-0" />
        )}
        <span className="text-xs truncate">{item.request.tool_name}</span>
        <span className="text-[10px] text-muted-foreground ml-auto">
          {new Date(item.respondedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>
    </div>
  );
}

// ---------- Trigger button ----------

export function NotificationTrigger({
  onClick,
  count,
}: {
  onClick: () => void;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className="relative p-2 rounded-lg hover:bg-muted transition-colors"
      aria-label={count > 0 ? `${count} pending permission requests` : "No pending permission requests"}
    >
      <Bell className="size-4 text-muted-foreground" />
      {count > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex items-center justify-center min-w-[16px] h-4 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1">
          {count}
        </span>
      )}
    </button>
  );
}
