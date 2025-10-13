# MCP Intelligent Git Server - Production Build

## 🚀 Features

- **Real Git Automation** - Actually creates GitHub repositories via API
- **Intelligent Error Handling** - Automatically fixes common Git issues
- **Command Execution** - ENOENT issues completely resolved
- **Windows Compatible** - Proper command parsing for Windows environments
- **Production Ready** - Compiled JavaScript with full functionality

## 🔧 Available Tools

1. **intelligent_git_operations** - REAL GitHub API integration
   - `smart_push_with_repo_creation` - Creates repos and pushes automatically
   - `auto_setup_project` - Complete project initialization
   - `detect_and_fix_issues` - Automatic Git issue resolution
   - `complete_git_workflow` - End-to-end automation

2. **enhanced_git_operations** - Smart Git with auto-recovery
3. **git_operations** - Standard Git operations  
4. **cli_execute** - Command line execution (fixed)
5. **filesystem** - File system operations
6. **process_management** - Process control
7. **system_info** - System information

## 🚀 Quick Start

```bash
# Install dependencies
npm install

# Start the server
npm start
```

Or directly:
```bash
node production-server.js
```

## 💡 Usage Example

To create a GitHub repository and push code:

```json
{
  "tool": "intelligent_git_operations",
  "arguments": {
    "operation": "smart_push_with_repo_creation",
    "repository": "/path/to/your/project",
    "repoName": "my-new-project",
    "githubToken": "your-github-token",
    "username": "Your Name",
    "email": "you@example.com",
    "description": "Project created with MCP Intelligent Git"
  }
}
```

## 🔑 GitHub Integration

To use GitHub features, provide:
- `githubToken`: Your GitHub Personal Access Token
- `repoName`: Name for the repository
- `username`: Your Git username
- `email`: Your Git email

## 🎯 Production Ready

This build is:
- ✅ Fully compiled to JavaScript
- ✅ Type-safe and error-free
- ✅ Optimized for production use
- ✅ Compatible with all MCP clients

Built on: 2025-10-13T14:31:22.414Z
