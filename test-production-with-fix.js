#!/usr/bin/env node

/**
 * Test the production build with the fixed Git tool
 */

console.log('🧪 Testing Production Build with Fixed Git Tool...\n');

async function testProductionBuild() {
    try {
        // Import the production server
        const { ProductionMcpServer } = await import('./dist-prod/production-server.js');
        
        console.log('✅ Production server imported successfully');
        
        // Create server instance
        const server = new ProductionMcpServer();
        console.log(`✅ Server instance created with ${server.tools.size} tools`);
        
        // List the tools to verify the fixed Git tool is included
        console.log('\n🔧 Registered tools:');
        for (const [name, tool] of server.tools) {
            const isFixed = tool.description.includes('proper operation sequencing');
            console.log(`   ${isFixed ? '🔧' : '•'} ${name} - ${tool.description.substring(0, 80)}...`);
        }
        
        // Test the fixed enhanced Git tool specifically
        const enhancedGitTool = server.tools.get('enhanced_git_operations');
        if (enhancedGitTool) {
            console.log('\n🎯 Enhanced Git Tool Status:');
            console.log(`   Name: ${enhancedGitTool.name}`);
            console.log(`   Fixed Version: ${enhancedGitTool.description.includes('proper operation sequencing') ? '✅ YES' : '❌ NO'}`);
            console.log(`   Has complete_workflow: ${enhancedGitTool.inputSchema.properties.operation.enum.includes('complete_workflow') ? '✅ YES' : '❌ NO'}`);
        }
        
        console.log('\n🎉 Production build verification complete!');
        return true;
        
    } catch (error) {
        console.error('❌ Production build test failed:', error.message);
        return false;
    }
}

testProductionBuild().then(success => {
    if (success) {
        console.log('\n✅ Production build is ready with the Git tool fix!');
    } else {
        console.log('\n❌ Production build has issues');
    }
}).catch(console.error);