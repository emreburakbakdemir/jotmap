interface ErrorCardProps {
  message: string;
  onRetry: () => void;
}

export function LoadingSpinner() {
  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0f172a',
    }}>
      <div style={{ textAlign: 'center', fontFamily: 'monospace' }}>
        <div style={{
          width: 40,
          height: 40,
          border: '3px solid #1e293b',
          borderTop: '3px solid #3b82f6',
          borderRadius: '50%',
          animation: 'spin 0.8s linear infinite',
          margin: '0 auto 16px',
        }} />
        <div style={{ color: '#94a3b8', fontSize: 13 }}>Loading topology...</div>
        <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
      </div>
    </div>
  );
}

export function ErrorCard({ message, onRetry }: ErrorCardProps) {
  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0f172a',
    }}>
      <div style={{
        background: '#1e293b',
        border: '1px solid #ef4444',
        borderRadius: 8,
        padding: '32px 40px',
        textAlign: 'center',
        fontFamily: 'monospace',
        maxWidth: 400,
      }}>
        <div style={{ fontSize: 28, marginBottom: 12 }}>!</div>
        <div style={{ color: '#f87171', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>
          Failed to load topology
        </div>
        <div style={{ color: '#94a3b8', fontSize: 12, marginBottom: 20, wordBreak: 'break-all' }}>
          {message}
        </div>
        <button
          onClick={onRetry}
          style={{
            background: '#3b82f6',
            color: '#ffffff',
            border: 'none',
            borderRadius: 4,
            padding: '8px 24px',
            fontSize: 12,
            fontFamily: 'monospace',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    </div>
  );
}

export function EmptyState() {
  return (
    <div style={{
      width: '100vw',
      height: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0f172a',
    }}>
      <div style={{
        textAlign: 'center',
        fontFamily: 'monospace',
      }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>⬡</div>
        <div style={{ color: '#94a3b8', fontSize: 14 }}>
          No load balancers found in this project.
        </div>
      </div>
    </div>
  );
}