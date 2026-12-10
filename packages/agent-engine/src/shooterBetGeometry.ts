import type { FeltKind } from './shooterSlip'

/** MCP settlement only; chip anchors are not used for physics. */
export const anchorFor = (
  _kind: FeltKind,
  _number: number | null,
  _spot: string | null,
): { x: number; y: number } => ({ x: 540, y: 1600 })