import { useState } from 'react';
import { Copy } from 'lucide-react';

export function ClaudeCommand({ label, request }: { label: string; request: () => string }) {
  const [message, setMessage] = useState('');
  async function copy() {
    const command = `/cleantake:cleantake ${request()}`;
    try {
      await navigator.clipboard.writeText(command);
      setMessage('Paste the copied command in Claude Code with CleanTake installed.');
    } catch {
      setMessage(`Copy this into Claude Code: ${command}`);
    }
  }
  return <>
    <button className="primary" onClick={copy}><Copy size={15}/>{label}</button>
    {message && <small role="status">{message}</small>}
  </>;
}
