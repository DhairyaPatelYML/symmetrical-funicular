# MCP CLI Server

A secure, production-ready MCP (Model Context Protocol) server for command-line tool execution with comprehensive validation and error handling.

## Features

- **🔒 Security First**: Command validation and dangerous command blocking
- **⚡ Fast & Reliable**: Optimized for performance with timeout protection  
- **🖥️ Cross-Platform**: Full Windows, macOS, and Linux support
- **🛠️ 7 Essential Tools**: Everything you need for development workflows

## Tools Available

| Tool | Description |
|------|-------------|
| `execute_command` | Execute shell commands with security controls |
| `get_system_info` | Retrieve system information and specs |
| `git_operations` | **Enhanced** Git version control operations (init, remote setup, complete workflows) |
| `package_manager` | NPM, Yarn, Pip, Composer, .NET package management |
| `run_operations` | Build, test, and process management |
| `docker_operations` | Docker container and image management |
| `gitlab_operations` | GitLab API integration |

## Quick Start

### Prerequisites
- Node.js 20+
- npm or yarn

### Installation
```bash
# Install dependencies
npm install

# Start the server
npm run dev

# Run tests
npm test
```

### Usage
The server communicates via MCP protocol over stdio. Example tool call:

```json
{
  "method": "tools/call",
  "params": {
    "name": "execute_command",
    "arguments": {
      "command": "echo",
      "args": ["Hello, World!"],
      "timeout": 5000
    }
  }
}
```

## Scripts

- `npm run dev` - Start development server
- `npm run build` - Build TypeScript to JavaScript  
- `npm run start` - Run the built server
- `npm test` - Run protocol compliance tests
- `npm run test:functional` - Run functionality verification tests
- `npm run test:all` - Run all tests
- `npm run typecheck` - TypeScript type checking
- `npm run clean` - Clean build artifacts

## Security Features

- Blocked dangerous commands (rm, del, format, shutdown, etc.)
- Input validation with Zod schemas
- Timeout protection for all operations
- Safe working directory handling
- Command pattern filtering

## Requirements

- **Node.js**: 20.0.0 or higher
- **Platform**: Windows, macOS, or Linux
- **Memory**: ~25MB base footprint
- **Dependencies**: @modelcontextprotocol/sdk, zod

## License

MIT License - see LICENSE file for details.

---

**Status**: ✅ Production Ready | **Tests**: ✅ 100% Pass Rate | **Platform**: ✅ Cross-Platform