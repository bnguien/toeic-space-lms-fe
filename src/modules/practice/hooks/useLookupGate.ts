import { useState } from "react";

/**
 * LMS stand-in for TOEIC Space's `useLookupGate` (vocabulary module). The LMS has no
 * "bôi đen để tra" layer, so the page's "Tra từ" switch keeps its own on/off state (the header
 * looks the same) but selecting text looks nothing up.
 */
export function useLookupGate(): { switchOn: boolean; setSwitchOn: (on: boolean) => void } {
  const [switchOn, setSwitchOn] = useState(false);
  return { switchOn, setSwitchOn };
}
