import { useState } from 'react';
import { Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { AcpPermissionRequest } from '@/lib/types';

interface PermissionCardProps {
  permission: AcpPermissionRequest;
  onRespond: (requestId: string, approved: boolean) => void;
}

export function PermissionCard({ permission, onRespond }: PermissionCardProps) {
  const [responded, setResponded] = useState(false);

  const handleRespond = (approved: boolean) => {
    setResponded(true);
    onRespond(permission.request_id, approved);
  };

  return (
    <div className="flex justify-start">
      <div className="max-w-[85%] w-full">
        <div className="border-l-4 border-l-amber-500 border rounded-xl bg-card overflow-hidden">
          <div className="px-4 py-3 space-y-3">
            {/* Header */}
            <div className="flex items-center gap-2">
              <Shield className="size-4 text-amber-500 shrink-0" />
              <span className="font-medium text-sm">Permission Required</span>
            </div>

            {/* Tool info */}
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="outline" className="text-xs">
                {permission.tool_name}
              </Badge>
              {permission.tool_kind && (
                <Badge variant="secondary" className="text-xs">
                  {permission.tool_kind}
                </Badge>
              )}
            </div>

            {/* Description */}
            {permission.description && (
              <p className="text-sm text-muted-foreground">
                {permission.description}
              </p>
            )}

            {/* Actions */}
            {responded ? (
              <Badge variant="secondary" className="text-xs">
                Responded
              </Badge>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleRespond(false)}
                  aria-label={`Deny ${permission.tool_name} permission`}
                >
                  Deny
                </Button>
                <Button
                  size="sm"
                  variant="default"
                  onClick={() => handleRespond(true)}
                  aria-label={`Approve ${permission.tool_name} permission`}
                >
                  Approve
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
