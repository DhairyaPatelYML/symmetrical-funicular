/**
 * Quick JavaScript version of the git tool with the critical fix
 */

export function buildGitCommand(operation, params) {
  const { message, branch, remote, url, files, options = {} } = params;
  const args = [];

  switch (operation) {
    case 'init':
      args.push('init');
      if (options.bare) args.push('--bare');
      if (options.quiet) args.push('--quiet');
      if (options.initialBranch) args.push('--initial-branch', options.initialBranch);
      break;

    case 'status':
      args.push('status', '--porcelain', '--branch');
      break;

    case 'add':
      args.push('add');
      if (files && files.length > 0) {
        args.push(...files);
      } else {
        args.push('.');
      }
      break;

    case 'branch':
      args.push('branch');
      // THE CRITICAL FIX: Remove -b flag which was causing Exit Code 128
      if (branch && options.create) {
        args.push(branch);  // ✅ CORRECT: git branch <branchname>
      } else if (branch && options.delete) {
        args.push('-d', branch);
      } else if (branch) {
        args.push(branch);
      }
      if (options.all) args.push('-a');
      if (options.remote) args.push('-r');
      break;

    case 'commit':
      args.push('commit');
      if (message) {
        args.push('-m', message);
      } else {
        args.push('-m', 'Automated commit via MCP CLI Server');
      }
      if (options.all) args.push('-a');
      if (options.amend) args.push('--amend');
      break;

    default:
      args.push(operation);
      if (branch) args.push(branch);
      break;
  }

  return args;
}

// Test the fix
console.log('Testing git command generation:');
console.log('');

const testCases = [
  {
    operation: 'branch',
    params: { branch: 'MCP-B', options: { create: true } },
    description: 'Create branch (the failing case)'
  },
  {
    operation: 'branch', 
    params: { branch: 'test-branch', options: { delete: true } },
    description: 'Delete branch'
  }
];

testCases.forEach((test, index) => {
  const result = buildGitCommand(test.operation, test.params);
  console.log(`Test ${index + 1}: ${test.description}`);
  console.log(`  Command: git ${result.join(' ')}`);
  console.log(`  Args: ${JSON.stringify(result)}`);
  
  if (test.params.options?.create && result.includes('-b')) {
    console.log('  ❌ STILL HAS -b FLAG - BUG NOT FIXED!');
  } else if (test.params.options?.create) {
    console.log('  ✅ No -b flag - fix working correctly');
  }
  console.log('');
});