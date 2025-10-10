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
 * Complete MCP Git Server
 * All essential git commands for everyday development
 */

const server = new Server(
  {
    name: "complete-mcp-git-server",
    version: "2.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Git utility function
async function runGitCommand(command: string, cwd: string = "."): Promise<{stdout: string, stderr: string, success: boolean}> {
  try {
    const result = await execAsync(command, { cwd });
    return { stdout: result.stdout, stderr: result.stderr, success: true };
  } catch (error: any) {
    return { 
      stdout: error.stdout || "", 
      stderr: error.stderr || error.message,
      success: false
    };
  }
}

// Format git output for better readability
function formatGitOutput(title: string, result: {stdout: string, stderr: string, success: boolean}, path: string = "."): string {
  let output = `🔧 ${title}\n📁 Path: ${path}\n\n`;
  
  if (result.success) {
    output += `✅ Success\n`;
    if (result.stdout.trim()) {
      output += `📤 Output:\n${result.stdout}\n`;
    }
  } else {
    output += `❌ Failed\n`;
    if (result.stderr.trim()) {
      output += `🚨 Error:\n${result.stderr}\n`;
    }
  }
  
  return output;
}

// Handler for listing all available git tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      // Repository Management
      {
        name: "git_init",
        description: "Initialize a new git repository",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." }
          }
        }
      },
      {
        name: "git_clone",
        description: "Clone a repository from remote URL",
        inputSchema: {
          type: "object",
          properties: {
            url: { type: "string", description: "Repository URL" },
            path: { type: "string", description: "Target directory" },
            branch: { type: "string", description: "Specific branch to clone" }
          },
          required: ["url"]
        }
      },
      {
        name: "git_status",
        description: "Show working tree status",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            short: { type: "boolean", description: "Short format", default: false }
          }
        }
      },

      // Branch Management
      {
        name: "git_branch",
        description: "List, create, or delete branches",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            action: { type: "string", enum: ["list", "create", "delete"], default: "list" },
            name: { type: "string", description: "Branch name" },
            remote: { type: "boolean", description: "Include remote branches", default: false }
          }
        }
      },
      {
        name: "git_checkout",
        description: "Switch branches or restore files",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            branch: { type: "string", description: "Branch name" },
            create: { type: "boolean", description: "Create new branch", default: false },
            files: { type: "array", items: { type: "string" }, description: "Files to restore" }
          }
        }
      },
      {
        name: "git_merge",
        description: "Merge branches",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            branch: { type: "string", description: "Branch to merge" },
            message: { type: "string", description: "Merge commit message" },
            no_ff: { type: "boolean", description: "No fast-forward", default: false }
          },
          required: ["branch"]
        }
      },

      // Staging and Commits
      {
        name: "git_add",
        description: "Add files to staging area",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            files: { type: "array", items: { type: "string" }, description: "Files to add" },
            all: { type: "boolean", description: "Add all files", default: false },
            update: { type: "boolean", description: "Add only tracked files", default: false }
          }
        }
      },
      {
        name: "git_commit",
        description: "Create a commit",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            message: { type: "string", description: "Commit message" },
            all: { type: "boolean", description: "Commit all tracked files", default: false },
            amend: { type: "boolean", description: "Amend last commit", default: false }
          },
          required: ["message"]
        }
      },
      {
        name: "git_reset",
        description: "Reset commits or files",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            mode: { type: "string", enum: ["soft", "mixed", "hard"], default: "mixed" },
            target: { type: "string", description: "Commit/branch to reset to", default: "HEAD" },
            files: { type: "array", items: { type: "string" }, description: "Files to reset" }
          }
        }
      },

      // Remote Operations
      {
        name: "git_remote",
        description: "Manage remotes",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            action: { type: "string", enum: ["list", "add", "remove", "set-url"], default: "list" },
            name: { type: "string", description: "Remote name" },
            url: { type: "string", description: "Remote URL" }
          }
        }
      },
      {
        name: "git_fetch",
        description: "Fetch from remote repository",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            remote: { type: "string", description: "Remote name", default: "origin" },
            branch: { type: "string", description: "Branch to fetch" },
            all: { type: "boolean", description: "Fetch all remotes", default: false }
          }
        }
      },
      {
        name: "git_pull",
        description: "Pull changes from remote",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            remote: { type: "string", description: "Remote name", default: "origin" },
            branch: { type: "string", description: "Branch to pull" },
            rebase: { type: "boolean", description: "Rebase instead of merge", default: false }
          }
        }
      },
      {
        name: "git_push",
        description: "Push changes to remote",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            remote: { type: "string", description: "Remote name", default: "origin" },
            branch: { type: "string", description: "Branch to push" },
            set_upstream: { type: "boolean", description: "Set upstream", default: false },
            force: { type: "boolean", description: "Force push", default: false }
          }
        }
      },

      // History and Information
      {
        name: "git_log",
        description: "Show commit history",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            max_count: { type: "number", description: "Limit number of commits", default: 10 },
            oneline: { type: "boolean", description: "One line per commit", default: true },
            graph: { type: "boolean", description: "Show branch graph", default: false },
            author: { type: "string", description: "Filter by author" },
            since: { type: "string", description: "Show commits since date" }
          }
        }
      },
      {
        name: "git_diff",
        description: "Show changes between commits, files, etc.",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            files: { type: "array", items: { type: "string" }, description: "Specific files" },
            staged: { type: "boolean", description: "Show staged changes", default: false },
            commit1: { type: "string", description: "First commit to compare" },
            commit2: { type: "string", description: "Second commit to compare" }
          }
        }
      },
      {
        name: "git_show",
        description: "Show commit details",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            commit: { type: "string", description: "Commit hash/reference", default: "HEAD" },
            name_only: { type: "boolean", description: "Show only file names", default: false }
          }
        }
      },

      // Stashing
      {
        name: "git_stash",
        description: "Stash working directory changes",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            action: { type: "string", enum: ["list", "push", "pop", "apply", "drop"], default: "list" },
            message: { type: "string", description: "Stash message" },
            index: { type: "number", description: "Stash index" }
          }
        }
      },

      // File Operations
      {
        name: "git_rm",
        description: "Remove files from repository",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            files: { type: "array", items: { type: "string" }, description: "Files to remove" },
            cached: { type: "boolean", description: "Remove from index only", default: false },
            recursive: { type: "boolean", description: "Remove directories recursively", default: false }
          },
          required: ["files"]
        }
      },
      {
        name: "git_mv",
        description: "Move/rename files",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            source: { type: "string", description: "Source file/directory" },
            destination: { type: "string", description: "Destination file/directory" }
          },
          required: ["source", "destination"]
        }
      },

      // Tags
      {
        name: "git_tag",
        description: "Manage tags",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            action: { type: "string", enum: ["list", "create", "delete"], default: "list" },
            name: { type: "string", description: "Tag name" },
            message: { type: "string", description: "Tag message" },
            commit: { type: "string", description: "Commit to tag", default: "HEAD" }
          }
        }
      },

      // Complete Workflow (Original)
      {
        name: "git_workflow",
        description: "Complete git workflow: init, add, commit, set remote, and push",
        inputSchema: {
          type: "object",
          properties: {
            path: { type: "string", description: "Repository path", default: "." },
            message: { type: "string", description: "Commit message", default: "Initial commit" },
            branch: { type: "string", description: "Branch name", default: "main" },
            remote: { type: "string", description: "Remote name", default: "origin" },
            url: { type: "string", description: "Remote repository URL" }
          },
          required: ["url"]
        }
      }
    ]
  };
});

// Handler for calling git tools
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const path = args?.path || ".";

  try {
    let result;
    let command = "";

    switch (name) {
      // Repository Management
      case "git_init":
        command = "git init";
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Initialize", result, path) }] };

      case "git_clone":
        const cloneUrl = args?.url;
        const clonePath = args?.path;
        const cloneBranch = args?.branch;
        if (!cloneUrl) throw new Error("Repository URL is required");
        
        command = `git clone ${cloneUrl}`;
        if (cloneBranch) command += ` -b ${cloneBranch}`;
        if (clonePath) command += ` "${clonePath}"`;
        
        result = await runGitCommand(command, ".");
        return { content: [{ type: "text", text: formatGitOutput("Git Clone", result, ".") }] };

      case "git_status":
        command = args?.short ? "git status -s" : "git status";
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Status", result, path) }] };

      // Branch Management
      case "git_branch":
        const branchAction = args?.action || "list";
        const branchName = args?.name;
        
        switch (branchAction) {
          case "list":
            command = args?.remote ? "git branch -a" : "git branch";
            break;
          case "create":
            if (!branchName) throw new Error("Branch name is required for create action");
            command = `git branch "${branchName}"`;
            break;
          case "delete":
            if (!branchName) throw new Error("Branch name is required for delete action");
            command = `git branch -d "${branchName}"`;
            break;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput(`Git Branch - ${branchAction}`, result, path) }] };

      case "git_checkout":
        const checkoutBranch = args?.branch;
        const checkoutFiles = args?.files;
        const createBranch = args?.create;
        
        if (checkoutFiles && checkoutFiles.length > 0) {
          command = `git checkout -- ${checkoutFiles.join(" ")}`;
        } else if (checkoutBranch) {
          command = createBranch ? `git checkout -b "${checkoutBranch}"` : `git checkout "${checkoutBranch}"`;
        } else {
          throw new Error("Either branch name or files must be specified");
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Checkout", result, path) }] };

      case "git_merge":
        const mergeBranch = args?.branch;
        if (!mergeBranch) throw new Error("Branch to merge is required");
        
        command = `git merge "${mergeBranch}"`;
        if (args?.message) command += ` -m "${args.message}"`;
        if (args?.no_ff) command += " --no-ff";
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Merge", result, path) }] };

      // Staging and Commits
      case "git_add":
        const addFiles = args?.files;
        const addAll = args?.all;
        const addUpdate = args?.update;
        
        if (addAll) {
          command = "git add .";
        } else if (addUpdate) {
          command = "git add -u";
        } else if (addFiles && addFiles.length > 0) {
          command = `git add ${addFiles.map(f => `"${f}"`).join(" ")}`;
        } else {
          throw new Error("Specify files to add, or use 'all' option");
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Add", result, path) }] };

      case "git_commit":
        const commitMessage = args?.message;
        if (!commitMessage) throw new Error("Commit message is required");
        
        command = `git commit -m "${commitMessage}"`;
        if (args?.all) command += " -a";
        if (args?.amend) command += " --amend";
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Commit", result, path) }] };

      case "git_reset":
        const resetMode = args?.mode || "mixed";
        const resetTarget = args?.target || "HEAD";
        const resetFiles = args?.files;
        
        if (resetFiles && resetFiles.length > 0) {
          command = `git reset ${resetFiles.map(f => `"${f}"`).join(" ")}`;
        } else {
          command = `git reset --${resetMode} ${resetTarget}`;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Reset", result, path) }] };

      // Remote Operations
      case "git_remote":
        const remoteAction = args?.action || "list";
        const remoteName = args?.name;
        const remoteUrl = args?.url;
        
        switch (remoteAction) {
          case "list":
            command = "git remote -v";
            break;
          case "add":
            if (!remoteName || !remoteUrl) throw new Error("Remote name and URL are required");
            command = `git remote add "${remoteName}" "${remoteUrl}"`;
            break;
          case "remove":
            if (!remoteName) throw new Error("Remote name is required");
            command = `git remote remove "${remoteName}"`;
            break;
          case "set-url":
            if (!remoteName || !remoteUrl) throw new Error("Remote name and URL are required");
            command = `git remote set-url "${remoteName}" "${remoteUrl}"`;
            break;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput(`Git Remote - ${remoteAction}`, result, path) }] };

      case "git_fetch":
        const fetchRemote = args?.remote || "origin";
        const fetchBranch = args?.branch;
        const fetchAll = args?.all;
        
        if (fetchAll) {
          command = "git fetch --all";
        } else {
          command = `git fetch "${fetchRemote}"`;
          if (fetchBranch) command += ` "${fetchBranch}"`;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Fetch", result, path) }] };

      case "git_pull":
        const pullRemote = args?.remote || "origin";
        const pullBranch = args?.branch;
        const pullRebase = args?.rebase;
        
        command = `git pull`;
        if (pullRebase) command += " --rebase";
        command += ` "${pullRemote}"`;
        if (pullBranch) command += ` "${pullBranch}"`;
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Pull", result, path) }] };

      case "git_push":
        const pushRemote = args?.remote || "origin";
        const pushBranch = args?.branch;
        const setUpstream = args?.set_upstream;
        const force = args?.force;
        
        command = `git push`;
        if (setUpstream) command += " -u";
        if (force) command += " --force";
        command += ` "${pushRemote}"`;
        if (pushBranch) command += ` "${pushBranch}"`;
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Push", result, path) }] };

      // History and Information
      case "git_log":
        const maxCount = args?.max_count || 10;
        const oneline = args?.oneline !== false;
        const graph = args?.graph;
        const author = args?.author;
        const since = args?.since;
        
        command = `git log --max-count=${maxCount}`;
        if (oneline) command += " --oneline";
        if (graph) command += " --graph";
        if (author) command += ` --author="${author}"`;
        if (since) command += ` --since="${since}"`;
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Log", result, path) }] };

      case "git_diff":
        const diffFiles = args?.files;
        const staged = args?.staged;
        const commit1 = args?.commit1;
        const commit2 = args?.commit2;
        
        command = "git diff";
        if (staged) command += " --staged";
        if (commit1 && commit2) command += ` "${commit1}" "${commit2}"`;
        else if (commit1) command += ` "${commit1}"`;
        if (diffFiles && diffFiles.length > 0) {
          command += ` -- ${diffFiles.map(f => `"${f}"`).join(" ")}`;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Diff", result, path) }] };

      case "git_show":
        const showCommit = args?.commit || "HEAD";
        const nameOnly = args?.name_only;
        
        command = `git show "${showCommit}"`;
        if (nameOnly) command += " --name-only";
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Show", result, path) }] };

      // Stashing
      case "git_stash":
        const stashAction = args?.action || "list";
        const stashMessage = args?.message;
        const stashIndex = args?.index;
        
        switch (stashAction) {
          case "list":
            command = "git stash list";
            break;
          case "push":
            command = "git stash push";
            if (stashMessage) command += ` -m "${stashMessage}"`;
            break;
          case "pop":
            command = "git stash pop";
            if (stashIndex !== undefined) command += ` stash@{${stashIndex}}`;
            break;
          case "apply":
            command = "git stash apply";
            if (stashIndex !== undefined) command += ` stash@{${stashIndex}}`;
            break;
          case "drop":
            command = "git stash drop";
            if (stashIndex !== undefined) command += ` stash@{${stashIndex}}`;
            break;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput(`Git Stash - ${stashAction}`, result, path) }] };

      // File Operations
      case "git_rm":
        const rmFiles = args?.files;
        if (!rmFiles || rmFiles.length === 0) throw new Error("Files to remove are required");
        
        command = "git rm";
        if (args?.cached) command += " --cached";
        if (args?.recursive) command += " -r";
        command += ` ${rmFiles.map(f => `"${f}"`).join(" ")}`;
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Remove", result, path) }] };

      case "git_mv":
        const source = args?.source;
        const destination = args?.destination;
        if (!source || !destination) throw new Error("Source and destination are required");
        
        command = `git mv "${source}" "${destination}"`;
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput("Git Move", result, path) }] };

      // Tags
      case "git_tag":
        const tagAction = args?.action || "list";
        const tagName = args?.name;
        const tagMessage = args?.message;
        const tagCommit = args?.commit || "HEAD";
        
        switch (tagAction) {
          case "list":
            command = "git tag -l";
            break;
          case "create":
            if (!tagName) throw new Error("Tag name is required");
            command = `git tag`;
            if (tagMessage) command += ` -a "${tagName}" -m "${tagMessage}"`;
            else command += ` "${tagName}"`;
            command += ` "${tagCommit}"`;
            break;
          case "delete":
            if (!tagName) throw new Error("Tag name is required");
            command = `git tag -d "${tagName}"`;
            break;
        }
        
        result = await runGitCommand(command, path);
        return { content: [{ type: "text", text: formatGitOutput(`Git Tag - ${tagAction}`, result, path) }] };

      // Complete Workflow (Original implementation)
      case "git_workflow":
        const workflowUrl = args?.url;
        if (!workflowUrl) throw new Error("Repository URL is required for git workflow");
        
        const workflowMessage = args?.message || "Initial commit";
        const workflowBranch = args?.branch || "main";
        const workflowRemote = args?.remote || "origin";
        
        const steps = [];
        let hasErrors = false;
        
        // Step 1: Check/init repository
        console.error(`🔍 Checking repository in ${path}`);
        const repoCheck = await runGitCommand("git rev-parse --is-inside-work-tree", path);
        
        if (!repoCheck.success) {
          console.error(`📁 Initializing repository in ${path}`);
          const initResult = await runGitCommand("git init", path);
          if (!initResult.success) {
            hasErrors = true;
            steps.push(`❌ Git init failed: ${initResult.stderr}`);
          } else {
            steps.push(`✅ Initialized git repository`);
          }
        } else {
          steps.push(`✅ Git repository exists`);
        }
        
        // Step 2: Create/switch to branch
        console.error(`🌿 Creating/switching to branch ${workflowBranch}`);
        const branchResult = await runGitCommand(`git checkout -B "${workflowBranch}"`, path);
        steps.push(`✅ Created/switched to branch '${workflowBranch}'`);
        
        // Step 3: Add files
        console.error(`📦 Adding files to staging area`);
        const addResult = await runGitCommand("git add .", path);
        steps.push(`✅ Added files to staging area`);
        
        // Step 4: Commit changes
        console.error(`💭 Checking for changes to commit`);
        const statusResult = await runGitCommand("git status --porcelain", path);
        
        if (statusResult.stdout.trim()) {
          const commitResult = await runGitCommand(`git commit -m "${workflowMessage}"`, path);
          if (!commitResult.success) {
            hasErrors = true;
            steps.push(`❌ Commit failed: ${commitResult.stderr}`);
          } else {
            steps.push(`✅ Committed changes: "${workflowMessage}"`);
          }
        } else {
          steps.push(`ℹ️  No changes to commit`);
        }
        
        // Step 5: Set remote
        console.error(`🔗 Setting remote ${workflowRemote} to ${workflowUrl}`);
        const remoteCheckResult = await runGitCommand(`git remote get-url "${workflowRemote}"`, path);
        
        if (!remoteCheckResult.success) {
          const addRemoteResult = await runGitCommand(`git remote add "${workflowRemote}" "${workflowUrl}"`, path);
          if (!addRemoteResult.success) {
            hasErrors = true;
            steps.push(`❌ Failed to add remote: ${addRemoteResult.stderr}`);
          } else {
            steps.push(`✅ Added remote '${workflowRemote}' -> ${workflowUrl}`);
          }
        } else {
          const setRemoteResult = await runGitCommand(`git remote set-url "${workflowRemote}" "${workflowUrl}"`, path);
          steps.push(`✅ Updated remote '${workflowRemote}' -> ${workflowUrl}`);
        }
        
        // Step 6: Push to remote
        console.error(`🚀 Pushing to ${workflowRemote}/${workflowBranch}`);
        const pushResult = await runGitCommand(`git push -u "${workflowRemote}" "${workflowBranch}"`, path);
        if (!pushResult.success) {
          hasErrors = true;
          steps.push(`❌ Push failed: ${pushResult.stderr}`);
        } else {
          steps.push(`✅ Successfully pushed to ${workflowRemote}/${workflowBranch}`);
        }
        
        // Format workflow response
        const status = hasErrors ? "❌ Completed with errors" : "✅ Workflow completed successfully";
        const summary = `
🔄 Complete Git Workflow Results
${status}

📁 Repository: ${path}
🌿 Branch: ${workflowBranch}
🔗 Remote: ${workflowRemote} -> ${workflowUrl}
💬 Message: "${workflowMessage}"

📋 Steps:
${steps.map(step => `   ${step}`).join('\n')}`;
        
        return { content: [{ type: "text", text: summary }] };

      default:
        throw new Error(`Unknown git tool: ${name}`);
    }

  } catch (error) {
    return {
      content: [{
        type: "text",
        text: `❌ Error executing ${name}: ${error.message}`
      }]
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Complete MCP Git Server started - All git commands available!");
}

// Run if this is the main module
if (process.argv[1] === new URL(import.meta.url).pathname || process.argv[1].endsWith('complete-git-server.ts')) {
  main().catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });
}