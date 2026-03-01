use std::collections::HashMap;
use std::sync::Arc;

use agent_client_protocol as acp;
use acp::Agent as _;
use log::{debug, error, info, warn};
use tauri::{AppHandle, Emitter};
use thiserror::Error;
use tokio::sync::{mpsc, oneshot, Mutex};
use tokio_util::compat::{TokioAsyncReadCompatExt, TokioAsyncWriteCompatExt};
use uuid::Uuid;

use super::process::{AgentProcess, ProcessError};
use super::types::*;

// ---------------------------------------------------------------------------
// Error type
// ---------------------------------------------------------------------------

#[derive(Debug, Error)]
pub enum AcpError {
    #[error("Process error: {0}")]
    Process(#[from] ProcessError),
    #[error("Connection error: {0}")]
    Connection(String),
    #[error("Protocol error: {0}")]
    Protocol(String),
    #[error("Session not active")]
    SessionNotActive,
    #[error("Timeout waiting for response")]
    Timeout,
    #[error("Agent not connected")]
    NotConnected,
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

// ---------------------------------------------------------------------------
// CloudCodeClient — implements the ACP `Client` trait
// ---------------------------------------------------------------------------
// This struct is the handler the ACP runtime calls into when the agent sends
// requests or notifications *to us* (the client).  It lives inside a
// `tokio::task::LocalSet` because the futures produced by the ACP crate are
// `!Send`.

/// Shared state that the [`CloudCodeClient`] handler uses to communicate with
/// the outer world (Tauri events, permission response channels, etc.).
struct ClientHandlerState {
    agent_id: String,
    app_handle: AppHandle,
    /// Pending permission requests waiting for a user decision.
    permission_senders: Mutex<HashMap<String, oneshot::Sender<bool>>>,
    /// Accumulated message content per session during a prompt call.
    accumulated_content: Mutex<HashMap<String, String>>,
}

/// The ACP `Client` trait implementation that handles incoming requests from
/// the agent (permission requests, session notifications, file I/O, etc.).
struct CloudCodeClient {
    state: Arc<ClientHandlerState>,
}

#[async_trait::async_trait(?Send)]
impl acp::Client for CloudCodeClient {
    // -- Required methods -----------------------------------------------------

    async fn request_permission(
        &self,
        args: acp::RequestPermissionRequest,
    ) -> acp::Result<acp::RequestPermissionResponse> {
        let request_id = Uuid::new_v4().to_string();

        info!(
            "Agent '{}' requesting permission: {:?}",
            self.state.agent_id, args
        );

        // Build a frontend-facing permission request and emit it.
        let perm_request = AcpPermissionRequest {
            id: request_id.clone(),
            tool_name: args
                .tool_call
                .fields
                .title
                .clone()
                .unwrap_or_default(),
            tool_kind: args.tool_call.fields.kind.as_ref().map(|k| format!("{:?}", k)),
            description: args
                .tool_call
                .fields
                .title
                .clone()
                .unwrap_or_default(),
            session_id: args.session_id.to_string(),
        };

        let _ = self
            .state
            .app_handle
            .emit("agent:permission_request", &perm_request);

        // Send native OS notification for permission request
        crate::notifications::notify_permission_request(
            &self.state.app_handle,
            &perm_request.tool_name,
        );

        // Set up a one-shot channel so the frontend can respond later.
        let (tx, rx) = oneshot::channel::<bool>();
        {
            let mut senders = self.state.permission_senders.lock().await;
            senders.insert(request_id.clone(), tx);
        }

        // Wait for the user's decision (or treat as denied on channel drop).
        let approved = rx.await.unwrap_or(false);

        debug!(
            "Permission '{}' resolved: approved={}",
            request_id, approved
        );

        // Pick the first option if approved, otherwise report cancelled.
        if approved {
            if let Some(first_option) = args.options.first() {
                Ok(acp::RequestPermissionResponse::new(
                    acp::RequestPermissionOutcome::Selected(
                        acp::SelectedPermissionOutcome::new(first_option.option_id.clone()),
                    ),
                ))
            } else {
                Ok(acp::RequestPermissionResponse::new(
                    acp::RequestPermissionOutcome::Cancelled,
                ))
            }
        } else {
            Ok(acp::RequestPermissionResponse::new(
                acp::RequestPermissionOutcome::Cancelled,
            ))
        }
    }

    async fn session_notification(&self, args: acp::SessionNotification) -> acp::Result<()> {
        let session_id = args.session_id.to_string();

        match args.update {
            acp::SessionUpdate::AgentMessageChunk(acp::ContentChunk { content, .. }) => {
                let text = match content {
                    acp::ContentBlock::Text(tc) => tc.text,
                    acp::ContentBlock::Image(_) => "<image>".into(),
                    acp::ContentBlock::Audio(_) => "<audio>".into(),
                    acp::ContentBlock::ResourceLink(rl) => rl.uri,
                    acp::ContentBlock::Resource(_) => "<resource>".into(),
                    _ => "<unknown>".into(),
                };
                // Clone text before it's moved into the chunk struct
                let text_for_acc = text.clone();
                let chunk = MessageChunk {
                    session_id: session_id.clone(),
                    content: text,
                    is_complete: false,
                };
                let _ = self.state.app_handle.emit("agent:message_chunk", &chunk);
                // Also accumulate for DB storage
                {
                    let mut acc = self.state.accumulated_content.lock().await;
                    let entry = acc.entry(session_id.clone()).or_default();
                    entry.push_str(&text_for_acc);
                }
            }
            acp::SessionUpdate::AgentThoughtChunk(acp::ContentChunk { content, .. }) => {
                let text = match content {
                    acp::ContentBlock::Text(tc) => tc.text,
                    _ => String::new(),
                };
                let chunk = MessageChunk {
                    session_id,
                    content: text,
                    is_complete: false,
                };
                let _ = self
                    .state
                    .app_handle
                    .emit("agent:thought_chunk", &chunk);
            }
            acp::SessionUpdate::ToolCall(tool_call) => {
                let info = ToolCallInfo {
                    session_id,
                    tool_name: tool_call.title.clone(),
                    tool_kind: Some(format!("{:?}", tool_call.kind)),
                    tool_call_id: tool_call.tool_call_id.to_string(),
                    status: format!("{:?}", tool_call.status),
                    input: tool_call
                        .raw_input
                        .as_ref()
                        .map(|v| serde_json::to_string(v).unwrap_or_default()),
                    output: None,
                };
                let _ = self.state.app_handle.emit("agent:tool_call", &info);
            }
            acp::SessionUpdate::ToolCallUpdate(update) => {
                let info = ToolCallInfo {
                    session_id,
                    tool_name: String::new(), // update doesn't repeat the name
                    tool_kind: None,
                    tool_call_id: update.tool_call_id.to_string(),
                    status: update
                        .fields
                        .status
                        .as_ref()
                        .map(|s| format!("{:?}", s))
                        .unwrap_or_else(|| "running".into()),
                    input: None,
                    output: None,
                };
                let _ = self
                    .state
                    .app_handle
                    .emit("agent:tool_call_update", &info);
            }
            acp::SessionUpdate::ConfigOptionUpdate(_config) => {
                debug!("Config option update received");
                // TODO: forward to frontend
            }
            acp::SessionUpdate::CurrentModeUpdate(_mode) => {
                debug!("Mode update received");
                // TODO: forward to frontend
            }
            acp::SessionUpdate::Plan(_plan) => {
                debug!("Plan update received");
                // TODO: forward to frontend
            }
            _ => {
                debug!("Unhandled session update variant");
            }
        }

        Ok(())
    }

    // -- Provided methods (file I/O, terminal) — stubs for now ----------------

    async fn read_text_file(
        &self,
        args: acp::ReadTextFileRequest,
    ) -> acp::Result<acp::ReadTextFileResponse> {
        info!("Agent requested read_text_file: {}", args.path.display());
        match std::fs::read_to_string(&args.path) {
            Ok(contents) => Ok(acp::ReadTextFileResponse::new(contents)),
            Err(e) => Err(acp::Error::into_internal_error(e)),
        }
    }

    async fn write_text_file(
        &self,
        args: acp::WriteTextFileRequest,
    ) -> acp::Result<acp::WriteTextFileResponse> {
        info!("Agent requested write_text_file: {}", args.path.display());
        match std::fs::write(&args.path, &args.content) {
            Ok(()) => Ok(acp::WriteTextFileResponse::new()),
            Err(e) => Err(acp::Error::into_internal_error(e)),
        }
    }
}

// ---------------------------------------------------------------------------
// AcpClient — owns one ACP connection + subprocess
// ---------------------------------------------------------------------------

/// Manages a single ACP connection to an agent.
pub struct AcpClient {
    agent_id: String,
    _process: Option<AgentProcess>,
    session_id: Option<acp::SessionId>,
    app_handle: AppHandle,
    /// Shared state with the `CloudCodeClient` handler running in the LocalSet.
    handler_state: Option<Arc<ClientHandlerState>>,
    /// Handle to send prompts into the LocalSet.
    prompt_tx: Option<mpsc::UnboundedSender<ClientCommand>>,
    is_connected: bool,
}

/// Commands sent from the outer (Send) world into the LocalSet worker.
enum ClientCommand {
    Prompt {
        content: String,
        reply: oneshot::Sender<Result<(), AcpError>>,
    },
    Cancel {
        reply: oneshot::Sender<Result<(), AcpError>>,
    },
    NewSession {
        working_dir: String,
        reply: oneshot::Sender<Result<String, AcpError>>,
    },
}

impl AcpClient {
    pub fn new(agent_id: String, app_handle: AppHandle) -> Self {
        Self {
            agent_id,
            _process: None,
            session_id: None,
            app_handle,
            handler_state: None,
            prompt_tx: None,
            is_connected: false,
        }
    }

    /// Connect to an agent by spawning its process and establishing an ACP
    /// connection.
    ///
    /// This spawns a background OS thread running a `tokio::task::LocalSet`
    /// because the ACP crate produces `!Send` futures.
    pub async fn connect(
        &mut self,
        cli_path: &str,
        acp_args: &[&str],
        working_dir: &str,
    ) -> Result<(), AcpError> {
        info!(
            "Connecting to agent '{}' at {}",
            self.agent_id, cli_path
        );

        // Spawn the agent subprocess.
        let mut process = AgentProcess::spawn(
            &self.agent_id,
            cli_path,
            acp_args,
            working_dir,
            vec![],
        )?;

        let stdin = process
            .take_stdin()
            .ok_or_else(|| AcpError::Connection("No stdin available".into()))?;
        let stdout = process
            .take_stdout()
            .ok_or_else(|| AcpError::Connection("No stdout available".into()))?;

        // Shared state between the Client handler and our outer API.
        let handler_state = Arc::new(ClientHandlerState {
            agent_id: self.agent_id.clone(),
            app_handle: self.app_handle.clone(),
            permission_senders: Mutex::new(HashMap::new()),
            accumulated_content: Mutex::new(HashMap::new()),
        });
        self.handler_state = Some(Arc::clone(&handler_state));

        // Channel for sending commands into the LocalSet worker.
        let (cmd_tx, mut cmd_rx) = mpsc::unbounded_channel::<ClientCommand>();
        self.prompt_tx = Some(cmd_tx);

        let agent_id = self.agent_id.clone();
        let working_dir_owned = working_dir.to_string();
        let crash_app_handle = self.app_handle.clone();
        let crash_agent_id = self.agent_id.clone();

        // The ACP crate's futures are `!Send`, so we run them on a dedicated
        // thread with a `LocalSet`.
        let (init_tx, init_rx) = oneshot::channel::<Result<String, AcpError>>();

        std::thread::spawn(move || {
            let rt = tokio::runtime::Builder::new_current_thread()
                .enable_all()
                .build()
                .expect("Failed to build tokio runtime for ACP LocalSet");

            let local = tokio::task::LocalSet::new();
            local.block_on(&rt, async move {
                // Bridge Tokio IO to futures IO traits.
                let writer = stdin.compat_write();
                let reader = stdout.compat();

                let client_handler = CloudCodeClient {
                    state: handler_state,
                };

                let (conn, handle_io) =
                    acp::ClientSideConnection::new(client_handler, writer, reader, |fut| {
                        tokio::task::spawn_local(fut);
                    });

                // Drive the I/O loop in the background.
                let io_crash_handle = crash_app_handle.clone();
                let io_crash_agent_id = crash_agent_id.clone();
                tokio::task::spawn_local(async move {
                    match handle_io.await {
                        Ok(()) => {
                            warn!("ACP I/O loop ended for agent '{}' (agent exited)", agent_id);
                        }
                        Err(e) => {
                            error!("ACP I/O error for agent '{}': {}", agent_id, e);
                        }
                    }
                    // Emit crash/disconnected event so frontend can offer reconnect
                    let _ = io_crash_handle.emit(
                        "agent:disconnected",
                        serde_json::json!({
                            "agent_id": io_crash_agent_id,
                            "reason": "Agent process exited unexpectedly"
                        }),
                    );
                });

                // Initialize the connection.
                let init_result = conn
                    .initialize(
                        acp::InitializeRequest::new(acp::ProtocolVersion::LATEST)
                            .client_capabilities(acp::ClientCapabilities::default())
                            .client_info(
                                acp::Implementation::new("cloudcode", env!("CARGO_PKG_VERSION"))
                                    .title("CloudCode"),
                            ),
                    )
                    .await;

                if let Err(e) = init_result {
                    let _ = init_tx.send(Err(AcpError::Protocol(e.to_string())));
                    return;
                }

                // Create the initial session.
                let session_result = conn
                    .new_session(
                        acp::NewSessionRequest::new(std::path::PathBuf::from(&working_dir_owned)),
                    )
                    .await;

                let session_id = match session_result {
                    Ok(resp) => {
                        let sid = resp.session_id.clone();
                        let _ = init_tx.send(Ok(sid.to_string()));
                        sid
                    }
                    Err(e) => {
                        let _ = init_tx.send(Err(AcpError::Protocol(e.to_string())));
                        return;
                    }
                };

                // Command processing loop — receives commands from the outer
                // (Send) world and executes them on the `!Send` connection.
                while let Some(cmd) = cmd_rx.recv().await {
                    match cmd {
                        ClientCommand::Prompt { content, reply } => {
                            let result = conn
                                .prompt(
                                    acp::PromptRequest::new(
                                        session_id.clone(),
                                        vec![content.into()],
                                    ),
                                )
                                .await;
                            let _ = reply.send(
                                result
                                    .map(|_| ())
                                    .map_err(|e| AcpError::Protocol(e.to_string())),
                            );
                        }
                        ClientCommand::Cancel { reply } => {
                            let result = conn
                                .cancel(
                                    acp::CancelNotification::new(session_id.clone()),
                                )
                                .await;
                            let _ = reply.send(
                                result.map_err(|e| AcpError::Protocol(e.to_string())),
                            );
                        }
                        ClientCommand::NewSession {
                            working_dir,
                            reply,
                        } => {
                            let result = conn
                                .new_session(
                                    acp::NewSessionRequest::new(
                                        std::path::PathBuf::from(&working_dir),
                                    ),
                                )
                                .await;
                            let _ = reply.send(
                                result
                                    .map(|r| r.session_id.to_string())
                                    .map_err(|e| AcpError::Protocol(e.to_string())),
                            );
                        }
                    }
                }
            });
        });

        // Wait for initialization to complete.
        let session_id_str = init_rx
            .await
            .map_err(|_| AcpError::Connection("Init channel dropped".into()))??;

        self.session_id = Some(acp::SessionId::from(session_id_str));
        self._process = Some(process);
        self.is_connected = true;

        let _ = self.app_handle.emit(
            "agent:status_change",
            serde_json::json!({
                "agent_id": self.agent_id,
                "status": "connected"
            }),
        );

        info!("Connected to agent '{}'", self.agent_id);
        Ok(())
    }

    /// Send a prompt to the agent.
    pub async fn send_prompt(&self, content: &str) -> Result<(), AcpError> {
        let tx = self.prompt_tx.as_ref().ok_or(AcpError::NotConnected)?;
        let (reply_tx, reply_rx) = oneshot::channel();
        tx.send(ClientCommand::Prompt {
            content: content.to_string(),
            reply: reply_tx,
        })
        .map_err(|_| AcpError::NotConnected)?;
        reply_rx
            .await
            .map_err(|_| AcpError::Connection("Reply channel dropped".into()))?
    }

    /// Cancel the current prompt.
    pub async fn cancel_prompt(&self) -> Result<(), AcpError> {
        let tx = self.prompt_tx.as_ref().ok_or(AcpError::NotConnected)?;
        let (reply_tx, reply_rx) = oneshot::channel();
        tx.send(ClientCommand::Cancel { reply: reply_tx })
            .map_err(|_| AcpError::NotConnected)?;
        reply_rx
            .await
            .map_err(|_| AcpError::Connection("Reply channel dropped".into()))?
    }

    /// Take (read and clear) accumulated content for the current session.
    pub async fn take_accumulated_content(&self) -> Option<String> {
        let state = self.handler_state.as_ref()?;
        let session_id = self.session_id.as_ref()?.to_string();
        let mut acc = state.accumulated_content.lock().await;
        acc.remove(&session_id)
    }

    /// Respond to a permission request from the agent.
    pub async fn respond_to_permission(
        &self,
        request_id: &str,
        approved: bool,
    ) -> Result<(), AcpError> {
        let state = self
            .handler_state
            .as_ref()
            .ok_or(AcpError::NotConnected)?;
        let mut senders = state.permission_senders.lock().await;
        if let Some(sender) = senders.remove(request_id) {
            let _ = sender.send(approved);
            Ok(())
        } else {
            warn!("No pending permission request with id '{}'", request_id);
            Err(AcpError::Protocol(format!(
                "No pending permission request: {}",
                request_id
            )))
        }
    }

    /// Create a new session (replaces the current one).
    pub async fn new_session(&mut self, working_dir: &str) -> Result<String, AcpError> {
        let tx = self.prompt_tx.as_ref().ok_or(AcpError::NotConnected)?;
        let (reply_tx, reply_rx) = oneshot::channel();
        tx.send(ClientCommand::NewSession {
            working_dir: working_dir.to_string(),
            reply: reply_tx,
        })
        .map_err(|_| AcpError::NotConnected)?;
        let sid = reply_rx
            .await
            .map_err(|_| AcpError::Connection("Reply channel dropped".into()))??;
        self.session_id = Some(acp::SessionId::from(sid.clone()));
        info!(
            "Created new session '{}' for agent '{}'",
            sid, self.agent_id
        );
        Ok(sid)
    }

    /// Disconnect from the agent.
    pub async fn disconnect(&mut self) -> Result<(), AcpError> {
        info!("Disconnecting from agent '{}'", self.agent_id);

        // Drop the command channel to shut down the LocalSet worker.
        self.prompt_tx = None;
        self.handler_state = None;
        self._process = None;
        self.session_id = None;
        self.is_connected = false;

        let _ = self.app_handle.emit(
            "agent:status_change",
            serde_json::json!({
                "agent_id": self.agent_id,
                "status": "disconnected"
            }),
        );

        Ok(())
    }

    /// Get current session ID.
    pub fn session_id(&self) -> Option<String> {
        self.session_id.as_ref().map(|s| s.to_string())
    }

    /// Check if connected.
    pub fn is_connected(&self) -> bool {
        self.is_connected
    }

    pub fn agent_id(&self) -> &str {
        &self.agent_id
    }
}

impl Drop for AcpClient {
    fn drop(&mut self) {
        // Process cleanup happens via AgentProcess::drop / kill_on_drop.
    }
}

// ---------------------------------------------------------------------------
// AcpManager — manages multiple ACP client connections
// ---------------------------------------------------------------------------

/// Manages multiple ACP client connections (one per active agent).
pub struct AcpManager {
    clients: Arc<Mutex<HashMap<String, AcpClient>>>,
    app_handle: AppHandle,
}

impl AcpManager {
    pub fn new(app_handle: AppHandle) -> Self {
        Self {
            clients: Arc::new(Mutex::new(HashMap::new())),
            app_handle,
        }
    }

    /// Connect to an agent.
    pub async fn connect_agent(
        &self,
        agent_id: &str,
        cli_path: &str,
        acp_args: &[&str],
        working_dir: &str,
    ) -> Result<(), AcpError> {
        let mut client = AcpClient::new(agent_id.to_string(), self.app_handle.clone());
        client.connect(cli_path, acp_args, working_dir).await?;

        let mut clients = self.clients.lock().await;
        clients.insert(agent_id.to_string(), client);
        Ok(())
    }

    /// Send a prompt to a specific agent.
    pub async fn send_prompt(&self, agent_id: &str, content: &str) -> Result<(), AcpError> {
        let clients = self.clients.lock().await;
        let client = clients.get(agent_id).ok_or(AcpError::NotConnected)?;
        client.send_prompt(content).await
    }

    /// Respond to a permission request.
    pub async fn respond_to_permission(
        &self,
        agent_id: &str,
        request_id: &str,
        approved: bool,
    ) -> Result<(), AcpError> {
        let clients = self.clients.lock().await;
        let client = clients.get(agent_id).ok_or(AcpError::NotConnected)?;
        client.respond_to_permission(request_id, approved).await
    }

    /// Cancel the current prompt for a specific agent.
    pub async fn cancel_prompt(&self, agent_id: &str) -> Result<(), AcpError> {
        let clients = self.clients.lock().await;
        let client = clients.get(agent_id).ok_or(AcpError::NotConnected)?;
        client.cancel_prompt().await
    }

    /// Take (read and clear) accumulated content for a specific agent's current session.
    pub async fn take_accumulated_content(&self, agent_id: &str) -> Option<String> {
        let clients = self.clients.lock().await;
        let client = clients.get(agent_id)?;
        client.take_accumulated_content().await
    }

    /// Get the current session ID for a specific agent.
    pub async fn get_session_id(&self, agent_id: &str) -> Option<String> {
        let clients = self.clients.lock().await;
        let client = clients.get(agent_id)?;
        client.session_id()
    }

    /// Disconnect from an agent.
    pub async fn disconnect_agent(&self, agent_id: &str) -> Result<(), AcpError> {
        let mut clients = self.clients.lock().await;
        if let Some(mut client) = clients.remove(agent_id) {
            client.disconnect().await?;
        }
        Ok(())
    }

    /// Disconnect all agents.
    pub async fn disconnect_all(&self) -> Result<(), AcpError> {
        let mut clients = self.clients.lock().await;
        for (_, mut client) in clients.drain() {
            if let Err(e) = client.disconnect().await {
                error!(
                    "Error disconnecting agent '{}': {}",
                    client.agent_id(),
                    e
                );
            }
        }
        Ok(())
    }

    /// Get list of connected agent IDs.
    pub async fn connected_agents(&self) -> Vec<String> {
        let clients = self.clients.lock().await;
        clients.keys().cloned().collect()
    }
}
