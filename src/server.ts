#!/usr/bin/env tsx

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

/**
 * Fresh MCP Git Server
 * Simple, clean implementation from scratch
 */

const server = new Server(
  {
    name: "mcp-git-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Handler for listing available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "hello",
        description: "Simple hello world test tool",
        inputSchema: {
          type: "object",
          properties: {
            name: {
              type: "string",
              description: "Name to greet",
              default: "World"
            }
          },
          additionalProperties: false
        }
      },
      {
        name: "git_status",
        description: "Get git repository status",
        inputSchema: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Repository path (defaults to current directory)",
              default: "."
            }
          },
          additionalProperties: false
        }
      },
      {
        name: "git_init",
        description: "Initialize a new git repository",
        inputSchema: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Path where to initialize repository",
              default: "."
            }
          },
          additionalProperties: false
        }
      },
      {
        name: "git_workflow",
        description: "Complete git workflow: init, add, commit, set remote, and push",
        inputSchema: {
          type: "object",
          properties: {
            path: {
              type: "string",
              description: "Repository path",
              default: "."
            },
            message: {
              type: "string",
              description: "Commit message",
              default: "Initial commit"
            },
            branch: {
              type: "string",
              description: "Branch name to create/use",
              default: "main"
            },
            remote: {
              type: "string",
              description: "Remote name",
              default: "origin"
            },
            url: {
              type: "string",
              description: "Remote repository URL (required for push)"
            }
          },
          required: ["url"],
          additionalProperties: false
        }
      }
    ]
  };
});

// Git utility functions
async function runGitCommand(command: string, cwd: string = "."): Promise<{stdout: string, stderr: string}> {
  try {
    const result = await execAsync(command, { cwd });
    return { stdout: result.stdout, stderr: result.stderr };
  } catch (error: any) {
    return { stdout: error.stdout || "", stderr: error.stderr || error.message };
  }
}

// Handler for calling tools
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  
  if (name === "hello") {
    const userName = args?.name || "World";
    return {
      content: [
        {
          type: "text",
          text: `Hello, ${userName}! The MCP Git Server is working correctly.`
        }
      ]
    };
  }
  
  if (name === "git_status") {
    const path = args?.path || ".";
    const result = await runGitCommand("git status --porcelain -b", path);
    
    return {
      content: [
        {
          type: "text",
          text: `Git Status for ${path}:\n\nOutput:\n${result.stdout}\n\nErrors (if any):\n${result.stderr}`
        }
      ]
    };
  }
  
  if (name === "git_init") {
    const path = args?.path || ".";
    const result = await runGitCommand("git init", path);
    
    return {
      content: [
        {
          type: "text",
          text: `Git Init in ${path}:\n\nOutput:\n${result.stdout}\n\nErrors (if any):\n${result.stderr}`
        }
      ]
    };
  }
  
  if (name === "git_workflow") {
    const path = args?.path || ".";
    const message = args?.message || "Initial commit";
    const branch = args?.branch || "main";
    const remote = args?.remote || "origin";
    const url = args?.url;
    
    if (!url) {
      throw new Error("Repository URL is required for git workflow");
    }
    
    const steps = [];
    let hasErrors = false;
    
    try {
      // Step 1: Check if git repo exists, if not initialize
      console.error(`🔍 Checking if git repository exists in ${path}`);
      const repoCheck = await runGitCommand("git rev-parse --is-inside-work-tree", path);
      
      if (repoCheck.stderr && !repoCheck.stdout.includes("true")) {
        console.error(`📁 Initializing git repository in ${path}`);
        const initResult = await runGitCommand("git init", path);
        if (initResult.stderr && !initResult.stdout.includes("Initialized")) {
          hasErrors = true;
          steps.push(`❌ Git init failed: ${initResult.stderr}`);
        } else {
          steps.push(`✅ Initialized git repository`);
        }
      } else {
        steps.push(`✅ Git repository already exists`);
      }
      
      // Step 2: Create/switch to branch
      console.error(`🌿 Creating/switching to branch ${branch}`);
      const branchResult = await runGitCommand(`git checkout -B ${branch}`, path);
      steps.push(`✅ Created/switched to branch '${branch}'`);
      
      // Step 3: Add all files
      console.error(`📦 Adding files to staging area`);
      const addResult = await runGitCommand("git add .", path);
      steps.push(`✅ Added files to staging area`);
      
      // Step 4: Check if there are changes and commit
      console.error(`💭 Checking for changes to commit`);
      const statusResult = await runGitCommand("git status --porcelain", path);
      
      if (statusResult.stdout.trim()) {
        const commitResult = await runGitCommand(`git commit -m "${message}"`, path);
        if (commitResult.stderr && commitResult.stderr.includes("error")) {
          hasErrors = true;
          steps.push(`❌ Commit failed: ${commitResult.stderr}`);
        } else {
          steps.push(`✅ Committed changes: "${message}"`);
        }
      } else {
        steps.push(`ℹ️  No changes to commit - working tree clean`);
      }
      
      // Step 5: Set remote origin
      console.error(`🔗 Setting remote origin to ${url}`);
      const remoteCheckResult = await runGitCommand(`git remote get-url ${remote}`, path);
      
      if (remoteCheckResult.stderr) {
        // Remote doesn't exist, add it
        const addRemoteResult = await runGitCommand(`git remote add ${remote} ${url}`, path);
        if (addRemoteResult.stderr && addRemoteResult.stderr.includes("error")) {
          hasErrors = true;
          steps.push(`❌ Failed to add remote: ${addRemoteResult.stderr}`);
        } else {
          steps.push(`✅ Added remote '${remote}' -> ${url}`);
        }
      } else {
        // Remote exists, update it
        const setRemoteResult = await runGitCommand(`git remote set-url ${remote} ${url}`, path);
        steps.push(`✅ Updated remote '${remote}' -> ${url}`);
      }
      
      // Step 6: Push to remote
      console.error(`🚀 Pushing to ${remote}/${branch}`);
      const pushResult = await runGitCommand(`git push -u ${remote} ${branch}`, path);
      if (pushResult.stderr && pushResult.stderr.includes("error")) {
        hasErrors = true;
        steps.push(`❌ Push failed: ${pushResult.stderr}`);
      } else {
        steps.push(`✅ Successfully pushed to ${remote}/${branch}`);
      }
      
      // Format response
      const status = hasErrors ? "❌ Completed with errors" : "✅ Workflow completed successfully";
      const summary = `
🔄 Git Workflow Results
${status}

📁 Repository: ${path}
🌿 Branch: ${branch}
🔗 Remote: ${remote} -> ${url}
💬 Message: "${message}"

📋 Steps:
${steps.map(step => `   ${step}`).join('\n')}`;
      
      return {
        content: [
          {
            type: "text",
            text: summary
          }
        ]
      };
      
    } catch (error) {
      return {
        content: [
          {
            type: "text",
            text: `❌ Git workflow failed: ${error}\n\nSteps completed:\n${steps.map(step => `   ${step}`).join('\n')}`
          }
        ]
      };
    }
  }
  
  throw new Error(`Unknown tool: ${name}`);
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  
  // Server will stay alive here naturally
  console.error("MCP Git Server started and ready");
}

// Run if this is the main module
if (process.argv[1] === new URL(import.meta.url).pathname || process.argv[1].endsWith('server.ts')) {
  main().catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });
}