import { spawn, ChildProcess } from "child_process";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";

export interface LocalAgent {
  id: string;
  name: string;
  status: "pending" | "running" | "completed" | "failed" | "stopped";
  prompt: string;
  model: string;
  createdAt: string;
  workspaceDir: string;
  pid?: number;
  logFile?: string;
}

interface AgentState {
  agents: Map<string, LocalAgent>;
  processes: Map<string, ChildProcess>;
}

const state: AgentState = {
  agents: new Map(),
  processes: new Map(),
};

const AGENTS_DIR = path.join(os.homedir(), ".continue", "local-agents");

// Ensure agents directory exists
function ensureAgentsDir(): void {
  if (!fs.existsSync(AGENTS_DIR)) {
    fs.mkdirSync(AGENTS_DIR, { recursive: true });
  }
}

// Generate unique agent ID
function generateAgentId(): string {
  return `agent-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Save agent state to disk
function saveAgentState(agent: LocalAgent): void {
  ensureAgentsDir();
  const agentFile = path.join(AGENTS_DIR, `${agent.id}.json`);
  fs.writeFileSync(agentFile, JSON.stringify(agent, null, 2));
}

// Load all agents from disk
function loadAgentsFromDisk(): LocalAgent[] {
  ensureAgentsDir();
  const agents: LocalAgent[] = [];

  try {
    const files = fs.readdirSync(AGENTS_DIR);
    for (const file of files) {
      if (file.endsWith(".json")) {
        try {
          const content = fs.readFileSync(path.join(AGENTS_DIR, file), "utf-8");
          const agent = JSON.parse(content) as LocalAgent;
          agents.push(agent);
          state.agents.set(agent.id, agent);
        } catch (e) {
          console.error(`Failed to load agent file ${file}:`, e);
        }
      }
    }
  } catch (e) {
    console.error("Failed to read agents directory:", e);
  }

  return agents;
}

/**
 * Create a new local background agent
 */
export async function createLocalAgent(
  prompt: string,
  model: string,
  workspaceDir: string,
  name?: string,
): Promise<LocalAgent> {
  ensureAgentsDir();

  const id = generateAgentId();
  const logFile = path.join(AGENTS_DIR, `${id}.log`);

  const agent: LocalAgent = {
    id,
    name: name || prompt.slice(0, 50),
    status: "pending",
    prompt,
    model,
    createdAt: new Date().toISOString(),
    workspaceDir,
    logFile,
  };

  state.agents.set(id, agent);
  saveAgentState(agent);

  // Start the agent process
  await startAgentProcess(agent);

  return agent;
}

/**
 * Start the Ollama process for an agent
 */
async function startAgentProcess(agent: LocalAgent): Promise<void> {
  const logStream = fs.createWriteStream(agent.logFile!, { flags: "a" });

  // Log the start
  logStream.write(`\n=== Agent Started: ${new Date().toISOString()} ===\n`);
  logStream.write(`Model: ${agent.model}\n`);
  logStream.write(`Workspace: ${agent.workspaceDir}\n`);
  logStream.write(`Prompt: ${agent.prompt}\n`);
  logStream.write(`---\n\n`);

  // Spawn Ollama process
  const process = spawn("ollama", ["run", agent.model], {
    cwd: agent.workspaceDir,
    stdio: ["pipe", "pipe", "pipe"],
    detached: true, // Allow it to run in background
  });

  agent.pid = process.pid;
  agent.status = "running";
  state.processes.set(agent.id, process);
  saveAgentState(agent);

  // Send the prompt to stdin
  if (process.stdin) {
    process.stdin.write(agent.prompt + "\n");
    process.stdin.end();
  }

  // Capture stdout
  if (process.stdout) {
    process.stdout.on("data", (data) => {
      logStream.write(data.toString());
    });
  }

  // Capture stderr
  if (process.stderr) {
    process.stderr.on("data", (data) => {
      logStream.write(`[STDERR] ${data.toString()}`);
    });
  }

  // Handle process exit
  process.on("exit", (code) => {
    const exitAgent = state.agents.get(agent.id);
    if (exitAgent) {
      exitAgent.status = code === 0 ? "completed" : "failed";
      exitAgent.pid = undefined;
      saveAgentState(exitAgent);
    }
    state.processes.delete(agent.id);
    logStream.write(
      `\n=== Agent Finished: ${new Date().toISOString()} (exit code: ${code}) ===\n`,
    );
    logStream.end();
  });

  process.on("error", (err) => {
    const errorAgent = state.agents.get(agent.id);
    if (errorAgent) {
      errorAgent.status = "failed";
      errorAgent.pid = undefined;
      saveAgentState(errorAgent);
    }
    logStream.write(`\n=== Agent Error: ${err.message} ===\n`);
    logStream.end();
  });
}

/**
 * List all local agents
 */
export function listLocalAgents(): LocalAgent[] {
  // Load from disk on first call
  if (state.agents.size === 0) {
    loadAgentsFromDisk();
  }

  return Array.from(state.agents.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

/**
 * Get a specific agent by ID
 */
export function getLocalAgent(id: string): LocalAgent | null {
  return state.agents.get(id) || null;
}

/**
 * Stop a running agent
 */
export function stopLocalAgent(id: string): boolean {
  const agent = state.agents.get(id);
  const process = state.processes.get(id);

  if (!agent) {
    return false;
  }

  if (process) {
    process.kill("SIGTERM");
    state.processes.delete(id);
  }

  agent.status = "stopped";
  agent.pid = undefined;
  saveAgentState(agent);

  return true;
}

/**
 * Delete an agent and its log file
 */
export function deleteLocalAgent(id: string): boolean {
  const agent = state.agents.get(id);

  if (!agent) {
    return false;
  }

  // Stop if running
  stopLocalAgent(id);

  // Delete files
  try {
    const agentFile = path.join(AGENTS_DIR, `${id}.json`);
    if (fs.existsSync(agentFile)) {
      fs.unlinkSync(agentFile);
    }
    if (agent.logFile && fs.existsSync(agent.logFile)) {
      fs.unlinkSync(agent.logFile);
    }
  } catch (e) {
    console.error(`Failed to delete agent files for ${id}:`, e);
  }

  state.agents.delete(id);
  return true;
}

/**
 * Get agent log content
 */
export function getAgentLog(id: string): string | null {
  const agent = state.agents.get(id);

  if (!agent || !agent.logFile) {
    return null;
  }

  try {
    return fs.readFileSync(agent.logFile, "utf-8");
  } catch (e) {
    return null;
  }
}
