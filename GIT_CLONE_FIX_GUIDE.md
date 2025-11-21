# Git Clone Operation Fix and Usage Guide

## ✅ FIXED: Git Clone Missing Repository URL

The `git_operations` tool now properly validates and handles git clone operations with comprehensive parameter support and clear error messages.

## 🚨 **Issues Fixed**

1. **Missing URL Validation**: Clone operations failed silently without proper URL validation
2. **Incomplete Parameters**: Limited support for clone options like depth, branch, etc.
3. **Poor Error Messages**: Unclear feedback when required parameters were missing
4. **execute_command Blocking**: Users were blocked when trying git commands through wrong tool

## 🔧 **Enhanced Clone Implementation**

### 1. **Required Parameter Validation**
```typescript
// CRITICAL: Validate repository URL is provided
if (!options.url && !options.repository) {
  return {
    content: [{
      type: "text",
      text: `❌ Missing repository URL for git clone operation

🔧 Required parameter missing:
• options.url or options.repository must contain the Git repository URL

📝 Example usage:
{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repo.git",
    "directory": "my-repo"
  }
}

ℹ️ For GitHub repositories:
• HTTPS: https://github.com/user/repo.git
• SSH: git@github.com:user/repo.git`
    }],
    isError: true,
  };
}
```

### 2. **Comprehensive Clone Options**
```typescript
// Clone options supported:
if (options.depth) args.push('--depth', options.depth.toString());
if (options.branch) args.push('--branch', options.branch);
if (options.single_branch) args.push('--single-branch');
if (options.shallow) args.push('--shallow-submodules');
if (options.recursive || options.recurse_submodules) args.push('--recursive');
if (options.bare) args.push('--bare');
if (options.mirror) args.push('--mirror');
if (options.quiet) args.push('--quiet');
if (options.verbose) args.push('--verbose');
```

### 3. **Flexible Parameter Names**
```typescript
// Support multiple parameter names for flexibility
const repoUrl = options.url || options.repository;
const targetDir = options.directory || options.target;
```

## 📋 **Usage Examples**

### **Basic Clone:**
```json
{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repository.git"
  }
}
```
**Result**: `git clone https://github.com/user/repository.git`

### **Clone with Directory:**
```json
{
  "operation": "clone", 
  "options": {
    "url": "https://github.com/user/repository.git",
    "directory": "my-project"
  }
}
```
**Result**: `git clone https://github.com/user/repository.git my-project`

### **Shallow Clone (Faster):**
```json
{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repository.git",
    "directory": "my-project",
    "depth": 1
  }
}
```
**Result**: `git clone --depth 1 https://github.com/user/repository.git my-project`

### **Clone Specific Branch:**
```json
{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repository.git",
    "branch": "develop",
    "single_branch": true,
    "directory": "my-project"
  }
}
```
**Result**: `git clone --branch develop --single-branch https://github.com/user/repository.git my-project`

### **Clone with Submodules:**
```json
{
  "operation": "clone",
  "options": {
    "url": "https://github.com/user/repository.git",
    "recursive": true,
    "directory": "my-project"
  }
}
```
**Result**: `git clone --recursive https://github.com/user/repository.git my-project`

## 🛠️ **Supported Clone Options**

| Option | Type | Description | Example |
|--------|------|-------------|---------|
| `url` or `repository` | string | **Required** - Repository URL | `"https://github.com/user/repo.git"` |
| `directory` or `target` | string | Target directory name | `"my-project"` |
| `depth` | number | Shallow clone depth | `1` |
| `branch` | string | Specific branch to clone | `"main"` |
| `single_branch` | boolean | Clone only specified branch | `true` |
| `shallow` | boolean | Shallow submodules | `true` |
| `recursive` | boolean | Clone submodules recursively | `true` |
| `bare` | boolean | Create bare repository | `true` |
| `mirror` | boolean | Create mirror repository | `true` |
| `quiet` | boolean | Suppress output | `true` |
| `verbose` | boolean | Verbose output | `true` |

## 🔗 **Repository URL Formats**

### **GitHub HTTPS (Recommended):**
```
https://github.com/username/repository.git
```

### **GitHub SSH (Requires SSH keys):**
```
git@github.com:username/repository.git
```

### **GitLab HTTPS:**
```
https://gitlab.com/username/repository.git
```

### **BitBucket HTTPS:**
```
https://bitbucket.org/username/repository.git
```

### **Self-hosted Git:**
```
https://git.company.com/path/to/repository.git
```

## 🚫 **Error Prevention**

### **Missing URL Error:**
```
❌ Missing repository URL for git clone operation

🔧 Required parameter missing:
• options.url or options.repository must contain the Git repository URL
```

### **Invalid Directory Error:**
```
❌ Target directory already exists and is not empty
```

### **Network Error:**
```
❌ Repository not found or network error
• Check repository URL is correct
• Verify network connectivity  
• Ensure repository is publicly accessible or credentials are configured
```

## 🎯 **Best Practices**

1. **Always specify a directory** for clone operations to avoid naming conflicts
2. **Use shallow clones** (`depth: 1`) for faster downloads when full history isn't needed
3. **Specify branch** for faster clones when working with specific branches
4. **Use HTTPS URLs** for public repositories (no authentication setup needed)
5. **Include recursive flag** if repository contains submodules

## ✅ **Result**

**The git clone operation now works reliably with:**

❌ **Before**: `❌ Missing repository URL in git clone command`  
✅ **After**: Comprehensive validation with clear error messages and full option support

**Example successful clone:**
```bash
git clone --depth 1 --branch main https://github.com/user/repo.git my-project
```

**All clone operations now require proper URL validation and provide helpful guidance for correct usage!**