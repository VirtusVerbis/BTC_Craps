interface McpAgentsButtonProps {
  open: boolean
  onToggle: () => void
}

export const McpAgentsButton = ({ open, onToggle }: McpAgentsButtonProps) => (
  <button
    type="button"
    className="mcp-agents-open-btn"
    aria-expanded={open}
    aria-controls="mcp-agents-panel"
    onClick={onToggle}
  >
    MCP Agents
  </button>
)