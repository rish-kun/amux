export function SettingsPage() {
  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8">
        <h1 className="mb-8 text-2xl font-bold text-text-primary">Settings</h1>

        {/* API Keys Section */}
        <section className="mb-8">
          <h2 className="mb-4 text-lg font-semibold text-text-primary">
            API Keys
          </h2>
          <div className="rounded-xl border border-black/5 bg-surface-secondary p-6 dark:border-white/5">
            <p className="text-sm text-text-muted">
              API key management will be available in a future update.
            </p>
          </div>
        </section>

        {/* MCP Servers Section */}
        <section className="mb-8">
          <h2 className="mb-4 text-lg font-semibold text-text-primary">
            MCP Servers
          </h2>
          <div className="rounded-xl border border-black/5 bg-surface-secondary p-6 dark:border-white/5">
            <p className="text-sm text-text-muted">
              MCP server configuration will be available in a future update.
            </p>
          </div>
        </section>

        {/* Permissions Section */}
        <section className="mb-8">
          <h2 className="mb-4 text-lg font-semibold text-text-primary">
            Permissions
          </h2>
          <div className="rounded-xl border border-black/5 bg-surface-secondary p-6 dark:border-white/5">
            <p className="text-sm text-text-muted">
              Permission policy configuration will be available in a future
              update.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
