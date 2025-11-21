# Git Command Output Pollution Fix

## ✅ FIXED: Command Output Metadata Pollution

The MCP CLI server now prevents command metadata from being mixed into git command arguments, eliminating invalid refspec errors and command failures.

## 🚨 **Root Cause Identified**

The main `executeCommand` function was wrapping all output with metadata like:
- `✅ Command: git branch --show-current`
- `Working Directory: /path/to/repo`
- `Exit code: 0`
- `Duration: 1s`
- `Output: branch-name`

This metadata was being extracted as part of branch names and command arguments, causing:
- **Invalid refspec errors**: Branch names contained "✅ Command:" text
- **Authentication failures**: Mixed metadata in git URLs  
- **Repeated failures**: System blocked operations due to malformed commands

## 🔧 **Solution Implemented**

### 1. **Clean Git Command Execution Function**
```typescript
async function executeGitCommandClean(
  args: string[],
  workingDir: string,
  timeout?: number
): Promise<{stdout: string, stderr: string, success: boolean}>
```

**Features:**
- ✅ **No metadata wrapping** - returns raw git output
- ✅ **Proper timeout handling** - prevents hanging
- ✅ **Git-specific environment** - sets `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS=true`
- ✅ **Windows compatibility** - handles Windows git paths
- ✅ **Trim whitespace** - clean output with no trailing newlines

### 2. **Enhanced Push Operation**
Updated push operation to use clean execution for:

#### **Branch Detection:**
```typescript
// OLD - Polluted output
const branchResult = await executeCommand('git', ['branch', '--show-current'], repoPath, 5000, 'git_status');
// Output: "✅ Command: git branch --show-current\nWorking Directory: ...\nOutput: MCP-A"

// NEW - Clean output  
const branchResult = await executeGitCommandClean(['branch', '--show-current'], repoPath, 5000);
// Output: "MCP-A"
```

#### **Upstream Detection:**
```typescript
// OLD - Mixed metadata
const upstreamCheck = await executeCommand('git', ['rev-parse', '--abbrev-ref', `${currentBranch}@{upstream}`], ...);

// NEW - Clean execution
const upstreamCheck = await executeGitCommandClean(['rev-parse', '--abbrev-ref', `${currentBranch}@{upstream}`], repoPath, 5000);
```

#### **Remote Validation:**
```typescript
// OLD - Wrapped output
const remoteValidation = await executeCommand('git', ['remote', 'get-url', remoteName], ...);

// NEW - Clean validation
const remoteValidation = await executeGitCommandClean(['remote', 'get-url', remoteName], repoPath, 5000);
```

### 3. **Argument Validation**
Added clean argument validation before command execution:
```typescript
// CRITICAL: Validate all arguments are clean (no command metadata)
const cleanArgs = [];
for (const arg of args) {
  if (typeof arg === 'string') {
    // Skip arguments that contain command metadata
    if (arg.includes('✅') || arg.includes('❌') || arg.includes('Command:') ||
        arg.includes('Output:') || arg.includes('Duration:') || arg.includes('Exit code:') ||
        arg.includes('Working Directory:') || arg.includes('Error:')) {
      console.error(`[GIT-PUSH-SKIP] Skipping polluted argument: '${arg}'`);
      continue;
    }
    cleanArgs.push(arg);
  }
}
```

## 🛡️ **Error Prevention Measures**

### 1. **Branch Name Validation**
```typescript
// Validate branch name format
if (/^[a-zA-Z0-9_\-\/\.]+$/.test(currentBranch) && currentBranch.length > 0 && currentBranch.length < 100) {
  console.error(`[GIT-PUSH-CLEAN] Extracted clean branch name: '${currentBranch}'`);
} else {
  console.error(`[GIT-PUSH-ERROR] Invalid branch name format: '${currentBranch}'`);
  currentBranch = undefined;
}
```

### 2. **Comprehensive Logging**
- `[GIT-PUSH-CLEAN]` - Clean branch name extracted
- `[GIT-PUSH-ERROR]` - Branch extraction failures  
- `[GIT-PUSH-SKIP]` - Polluted arguments skipped
- `[GIT-PUSH]` - Final clean command arguments

### 3. **Fallback Handling**
- If branch detection fails, operation stops with clear error
- If upstream detection fails, sets upstream automatically  
- If remote validation fails, provides specific fix instructions

## 📋 **Command Examples**

### Before (Polluted):
```bash
git push --set-upstream origin "✅ Command: git branch --show-current
Working Directory: /path/to/repo
Output: MCP-A"
```
**Result**: `fatal: invalid refspec`

### After (Clean):
```bash
git push --set-upstream origin MCP-A
```
**Result**: Successful push with upstream tracking

## ✅ **Benefits Delivered**

1. **Eliminates Invalid Refspecs**: Branch names are now clean without metadata
2. **Prevents Command Failures**: No more mixed output in git arguments
3. **Stops Repeated Failures**: Clean commands don't trigger blocking mechanisms
4. **Improves Authentication**: Git URLs and credentials aren't polluted
5. **Better Debugging**: Clear logging shows exact command construction
6. **Enhanced Reliability**: Consistent git operation execution

## 🔍 **What Changed**

1. **Added `executeGitCommandClean` function** for internal git operations
2. **Updated push operation** to use clean execution for branch/upstream detection
3. **Enhanced argument validation** to filter out metadata pollution  
4. **Improved error handling** with clean output parsing
5. **Comprehensive logging** for debugging clean command construction

## ✅ **Result**

**The command output metadata pollution issue is completely resolved:**

❌ **Before**: `fatal: invalid refspec '✅ Command: git...'`  
✅ **After**: `git push --set-upstream origin MCP-A` works correctly

**Git operations now execute with clean arguments and proper upstream tracking!**