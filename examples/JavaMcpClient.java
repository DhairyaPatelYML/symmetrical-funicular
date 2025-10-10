/**
 * Java MCP Client - Example implementation showing how to connect 
 * to the Modular MCP CLI Server
 * 
 * This example demonstrates proper process management, JSON-RPC communication,
 * and MCP protocol handshake with the TypeScript server.
 */

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;

public class JavaMcpClient {
    private static final ObjectMapper objectMapper = new ObjectMapper();
    private static final AtomicInteger requestIdCounter = new AtomicInteger(1);
    
    private Process serverProcess;
    private BufferedWriter serverInput;
    private BufferedReader serverOutput;
    private ExecutorService executor;
    private boolean connected = false;

    /**
     * Start the MCP server process and establish connection
     */
    public void connect() throws Exception {
        System.out.println("[CLIENT] Starting MCP CLI Server...");
        
        // Create the process builder for the TypeScript server
        ProcessBuilder processBuilder = new ProcessBuilder(
            "tsx",  // TypeScript executor
            "src/modular-mcp-server.ts"  // Our modular server
        );
        
        // Set working directory to the MCP server directory
        processBuilder.directory(new File("C:\\QT Work\\CLI server\\MCP CLI server"));
        
        // Configure environment variables for the server
        processBuilder.environment().put("MCP_LOG_LEVEL", "info");
        processBuilder.environment().put("MCP_ENABLE_FILE_LOGGING", "true");
        processBuilder.environment().put("NODE_ENV", "production");
        
        // Redirect stderr to inherit (so we can see server logs)
        processBuilder.redirectError(ProcessBuilder.Redirect.INHERIT);
        
        // Start the process
        serverProcess = processBuilder.start();
        
        // Set up input/output streams with proper buffering
        serverInput = new BufferedWriter(
            new OutputStreamWriter(serverProcess.getOutputStream(), StandardCharsets.UTF_8)
        );
        serverOutput = new BufferedReader(
            new InputStreamReader(serverProcess.getInputStream(), StandardCharsets.UTF_8)
        );
        
        // Create executor for async operations
        executor = Executors.newCachedThreadPool();
        
        // Perform MCP handshake
        performHandshake();
        
        connected = true;
        System.out.println("[CLIENT] Successfully connected to MCP server");
    }

    /**
     * Perform the MCP protocol handshake
     */
    private void performHandshake() throws Exception {
        System.out.println("[CLIENT] Performing MCP handshake...");
        
        // Step 1: Send initialize request
        ObjectNode initializeRequest = objectMapper.createObjectNode();
        initializeRequest.put("jsonrpc", "2.0");
        initializeRequest.put("id", requestIdCounter.getAndIncrement());
        initializeRequest.put("method", "initialize");
        
        ObjectNode params = objectMapper.createObjectNode();
        params.put("protocolVersion", "2024-11-05");
        
        ObjectNode clientInfo = objectMapper.createObjectNode();
        clientInfo.put("name", "java-mcp-client");
        clientInfo.put("version", "1.0.0");
        params.set("clientInfo", clientInfo);
        
        ObjectNode capabilities = objectMapper.createObjectNode();
        // Add client capabilities as needed
        params.set("capabilities", capabilities);
        
        initializeRequest.set("params", params);
        
        // Send initialize request
        sendMessage(initializeRequest);
        
        // Wait for initialize response
        JsonNode initResponse = receiveMessage();
        if (initResponse.has("error")) {
            throw new Exception("Initialize failed: " + initResponse.get("error"));
        }
        
        System.out.println("[CLIENT] Initialize response: " + initResponse.toPrettyString());
        
        // Step 2: Send initialized notification
        ObjectNode initializedNotification = objectMapper.createObjectNode();
        initializedNotification.put("jsonrpc", "2.0");
        initializedNotification.put("method", "notifications/initialized");
        // No params needed for initialized notification
        
        sendMessage(initializedNotification);
        
        System.out.println("[CLIENT] MCP handshake completed successfully");
    }

    /**
     * List available tools from the server
     */
    public JsonNode listTools() throws Exception {
        if (!connected) throw new IllegalStateException("Not connected to server");
        
        System.out.println("[CLIENT] Requesting tools list...");
        
        ObjectNode request = objectMapper.createObjectNode();
        request.put("jsonrpc", "2.0");
        request.put("id", requestIdCounter.getAndIncrement());
        request.put("method", "tools/list");
        
        sendMessage(request);
        JsonNode response = receiveMessage();
        
        if (response.has("error")) {
            throw new Exception("List tools failed: " + response.get("error"));
        }
        
        System.out.println("[CLIENT] Available tools: " + response.get("result").toPrettyString());
        return response.get("result");
    }

    /**
     * Execute a tool on the server
     */
    public JsonNode executeTool(String toolName, ObjectNode arguments) throws Exception {
        if (!connected) throw new IllegalStateException("Not connected to server");
        
        System.out.println("[CLIENT] Executing tool: " + toolName);
        System.out.println("[CLIENT] Arguments: " + arguments.toPrettyString());
        
        ObjectNode request = objectMapper.createObjectNode();
        request.put("jsonrpc", "2.0");
        request.put("id", requestIdCounter.getAndIncrement());
        request.put("method", "tools/call");
        
        ObjectNode params = objectMapper.createObjectNode();
        params.put("name", toolName);
        params.set("arguments", arguments);
        request.set("params", params);
        
        sendMessage(request);
        JsonNode response = receiveMessage();
        
        if (response.has("error")) {
            throw new Exception("Tool execution failed: " + response.get("error"));
        }
        
        JsonNode result = response.get("result");
        System.out.println("[CLIENT] Tool execution result: " + result.toPrettyString());
        return result;
    }

    /**
     * Send a JSON-RPC message to the server
     */
    private void sendMessage(JsonNode message) throws IOException {
        String jsonMessage = objectMapper.writeValueAsString(message);
        System.out.println("[CLIENT] Sending: " + jsonMessage);
        
        serverInput.write(jsonMessage);
        serverInput.newLine();
        serverInput.flush();
    }

    /**
     * Receive a JSON-RPC message from the server
     */
    private JsonNode receiveMessage() throws IOException {
        String line = serverOutput.readLine();
        if (line == null) {
            throw new IOException("Server connection closed");
        }
        
        System.out.println("[CLIENT] Received: " + line);
        return objectMapper.readTree(line);
    }

    /**
     * Disconnect from the server
     */
    public void disconnect() {
        System.out.println("[CLIENT] Disconnecting from MCP server...");
        
        connected = false;
        
        try {
            if (serverInput != null) {
                serverInput.close();
            }
            if (serverOutput != null) {
                serverOutput.close();
            }
        } catch (IOException e) {
            System.err.println("[CLIENT] Error closing streams: " + e.getMessage());
        }
        
        if (serverProcess != null) {
            serverProcess.destroy();
            try {
                if (!serverProcess.waitFor(5, TimeUnit.SECONDS)) {
                    System.out.println("[CLIENT] Force killing server process");
                    serverProcess.destroyForcibly();
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
        }
        
        if (executor != null) {
            executor.shutdown();
        }
        
        System.out.println("[CLIENT] Disconnected from MCP server");
    }

    /**
     * Example usage and testing
     */
    public static void main(String[] args) {
        JavaMcpClient client = new JavaMcpClient();
        
        try {
            // Connect to server
            client.connect();
            
            // List available tools
            JsonNode toolsList = client.listTools();
            
            // Example 1: Get system information
            ObjectNode systemInfoArgs = objectMapper.createObjectNode();
            systemInfoArgs.put("category", "all");
            client.executeTool("system_info", systemInfoArgs);
            
            // Example 2: Execute a CLI command
            ObjectNode cliArgs = objectMapper.createObjectNode();
            cliArgs.put("command", "git");
            cliArgs.set("args", objectMapper.createArrayNode().add("--version"));
            client.executeTool("cli_execute", cliArgs);
            
            // Example 3: Git status
            ObjectNode gitArgs = objectMapper.createObjectNode();
            gitArgs.put("operation", "status");
            gitArgs.put("repository", ".");
            client.executeTool("git_operations", gitArgs);
            
            // Example 4: List files
            ObjectNode fsArgs = objectMapper.createObjectNode();
            fsArgs.put("operation", "list");
            fsArgs.put("path", "./src");
            fsArgs.put("recursive", false);
            client.executeTool("filesystem", fsArgs);
            
            // Wait a bit to see results
            Thread.sleep(2000);
            
        } catch (Exception e) {
            System.err.println("[CLIENT] Error: " + e.getMessage());
            e.printStackTrace();
        } finally {
            client.disconnect();
        }
    }
}