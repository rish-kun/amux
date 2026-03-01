//! Placeholder interfaces for a future multi-agent orchestration system.
//!
//! This module provides type definitions that will be used to coordinate
//! multiple AI agents in executing complex, multi-step tasks.

use serde::{Deserialize, Serialize};

/// Configuration for the orchestrator's behavior.
///
/// Controls concurrency limits, timeouts, retry behavior, and execution strategy.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OrchestratorConfig {
    pub max_concurrent_agents: usize,
    pub timeout_secs: u64,
    pub retry_count: u32,
    pub strategy: OrchestratorStrategy,
}

/// Strategy for executing tasks in the orchestrator.
///
/// Defines how multiple agents should coordinate their execution.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OrchestratorStrategy {
    Sequential,
    Parallel,
    Pipeline,
    Consensus,
}

/// Represents a directed acyclic graph of tasks to be executed by agents.
///
/// Contains tasks, edges defining dependencies between tasks, and overall status.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskGraph {
    pub id: String,
    pub tasks: Vec<Task>,
    pub edges: Vec<TaskEdge>,
    pub status: TaskGraphStatus,
    pub created_at: String,
}

/// A single unit of work to be executed by an agent.
///
/// Represents a discrete task with dependencies, status tracking, and result storage.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Task {
    pub id: String,
    pub agent_id: String,
    pub prompt: String,
    pub dependencies: Vec<String>,
    pub status: TaskStatus,
    pub result: Option<String>,
    pub error: Option<String>,
}

/// A directed edge between two tasks in the task graph.
///
/// Defines a dependency relationship, optionally with a condition for execution.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TaskEdge {
    pub from_task_id: String,
    pub to_task_id: String,
    pub condition: Option<String>,
}

/// The current state of a task within the orchestrator.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskStatus {
    Pending,
    Running,
    Completed,
    Failed,
    Cancelled,
    Skipped,
}

/// The current state of a task graph within the orchestrator.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum TaskGraphStatus {
    Draft,
    Running,
    Completed,
    PartiallyCompleted,
    Failed,
    Cancelled,
}
